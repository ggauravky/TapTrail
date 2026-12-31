import "server-only";
import { cimd } from "@better-auth/cimd";
import { fetchClientMetadataResource } from "@better-auth/cimd/node";
import { mcp } from "@better-auth/mcp";
import { getAuthenticatorName, passkey } from "@better-auth/passkey";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { generateId } from "better-auth";
import { APIError, isAPIError } from "better-auth/api";
import { betterAuth } from "better-auth/minimal";
import { nextCookies } from "better-auth/next-js";
import { jwt } from "better-auth/plugins";
import { z } from "zod";
import { stopAccount } from "@/lib/accounts/delete";
import { appUrl, siteUrl } from "@/lib/app-url";
import { db } from "@/lib/db";
import { reportError } from "@/lib/errors";
import { resourceUrl } from "@/lib/mcp/oauth";
import { GRANTS } from "@/lib/mcp/scopes";
import { signUpsPaused } from "@/lib/security/pauses";
import { SIGN_UPS_PAUSED } from "@/lib/sign-in/errors";
import { signUpOnce } from "@/lib/sign-in/once";
import { ALLOW_PAGE, COOKIE_PREFIX, SESSION_DAYS } from "@/lib/sign-in/paths";

/**
 * Signing in, with Google or a passkey, and letting AI apps in. Only Google can make an account. Better Auth does all of it:
 * the way to Google and back, the session and its cookie, and the tokens of apps.
 * Only the addresses with a file under app/api/auth are open. Asked for on first use, so a build needs no
 * secrets, and separate from lib/env.ts, so short links work without these.
 */

const settings = z.object({
  BETTER_AUTH_SECRET: z.string().min(32),
  GOOGLE_CLIENT_ID: z.string().min(1),
  GOOGLE_CLIENT_SECRET: z.string().min(1),
});

/** Google's tokens could read more about a person later. We never need them again. */
const withoutTokens = { accessToken: null, refreshToken: null, idToken: null, accessTokenExpiresAt: null, refreshTokenExpiresAt: null };

async function isClosed(id: string): Promise<boolean> {
  const row = await db().user.findUnique({ where: { id }, select: { blockedAt: true, deletedAt: true } });
  return Boolean(row?.blockedAt ?? row?.deletedAt);
}

function create() {
  const found = settings.safeParse(process.env);
  if (!found.success) {
    throw new Error(`Missing or invalid environment variables: ${found.error.issues.map((issue) => issue.path.join(".")).join(", ")}`);
  }
  const site = siteUrl();
  const { BETTER_AUTH_SECRET: secret, GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: clientSecret } = found.data;
  return betterAuth({
    appName: "TapTrail",
    baseURL: appUrl(),
    secret,
    database: prismaAdapter(db(), { provider: "postgresql", transaction: true }),
    socialProviders: {
      google: {
        clientId,
        clientSecret,
        // Many people have more than one Google account, and the wrong one looks like lost links.
        prompt: "select_account",
        disableIdTokenSignIn: true,
        // Only name and email, never what someone allowed another app of ours.
        includeGrantedScopes: false,
      },
    },
    user: {
      modelName: "authUser",
      deleteUser: {
        enabled: true,
        // If this fails, the account stays, so the person can try again.
        beforeDelete: (user) => stopAccount(user.id),
      },
    },
    session: {
      modelName: "authSession",
      // A fixed time. Pages cannot write cookies, so a session that grows would outlive its cookie.
      expiresIn: SESSION_DAYS * 86_400,
      disableSessionRefresh: true,
    },
    account: {
      modelName: "authAccount",
      updateAccountOnSignIn: false,
      // An account from before Google sign-in is connected the first time, only when both
      // Google and our own record say that its email is verified. Do not add
      // `trustedProviders` here: it would skip the first half of that check.
      accountLinking: { enabled: true, requireLocalEmailVerified: true, updateUserInfoOnLink: true },
    },
    verification: { modelName: "authVerification" },
    databaseHooks: {
      user: {
        create: {
          before: async () => {
            if (signUpsPaused.getStore()) throw new APIError("FORBIDDEN", { code: SIGN_UPS_PAUSED, message: "New accounts are paused" });
          },
        },
      },
      session: { create: { before: async (session) => ({ data: { ...session, ipAddress: null, userAgent: null } }) } },
      account: {
        create: { before: async (account) => ({ data: { ...account, ...withoutTokens } }) },
        update: { before: async (account) => ({ data: { ...account, ...withoutTokens } }) },
      },
    },
    advanced: {
      cookiePrefix: COOKIE_PREFIX,
      // Said out loud, because Better Auth turns this check off in tests.
      disableOriginCheck: false,
      // The same form as the IDs that people already have.
      database: { generateId: ({ model }) => (model === "user" || model === "authUser" ? `user_${generateId(27)}` : generateId(32)) },
    },
    // Per server and network, for the way back from Google. As generous as the "signIn" limit, for the same reason.
    rateLimit: { customRules: { "/callback/google": { window: 10, max: 300 } } },
    onAPIError: {
      errorURL: "/sign-in",
      // Refusals are normal. Everything else is a fault of ours.
      onError: async (error) => {
        if (!isAPIError(error) || error.statusCode >= 500) await reportError("Sign-in server", error);
      },
    },
    telemetry: { enabled: false },
    // A session as a token has the same signature as the token of an app, so none are made.
    disabledPaths: ["/token"],
    plugins: [
      jwt({ disableSettingJwtHeader: true, schema: { jwks: { modelName: "authKey" } } }),
      mcp({
        loginPage: "/sign-in",
        consentPage: ALLOW_PAGE,
        resource: resourceUrl(),
        // Prisma cannot store the resource without its own list of permissions.
        resources: [{ identifier: resourceUrl(), name: "TapTrail", allowedScopes: [...GRANTS] }],
        scopes: [...GRANTS],
        grantTypes: ["authorization_code", "refresh_token"],
        // Most apps introduce themselves the first time. They get nothing until a person allows them.
        allowDynamicClientRegistration: true,
        allowUnauthenticatedClientRegistration: true,
        clientRegistrationDefaultApplicationType: "infer",
        // Per server. Apps in the cloud renew the tokens of many people from one address.
        // A blocked person's app gets no new token. The old one is refused in lib/mcp/gate.ts.
        customAccessTokenClaims: async ({ user }) => {
          if (user && (await isClosed(user.id))) throw new APIError("FORBIDDEN", { error: "access_denied", error_description: "TapTrail blocked this account." });
          return {};
        },
        rateLimit: { token: { window: 60, max: 300 }, authorize: { window: 60, max: 60 }, register: { window: 60, max: 30 }, revoke: { window: 60, max: 60 } },
      }),
      cimd({ fetchClientMetadataResource, metadataProfile: "mcp-2026-07-28" }),
      passkey({
        rpName: "TapTrail",
        // A passkey belongs to this host for good. On another domain people sign in with Google and add a new one.
        rpID: site.hostname,
        origin: site.origin,
        // Found without typing an email address, and only after a fingerprint, a face or a PIN.
        authenticatorSelection: { residentKey: "required", userVerification: "required" },
        registration: { afterVerification: ({ verification }) => ({ name: getAuthenticatorName(verification.registrationInfo?.aaguid) ?? "Passkey" }) },
        advanced: { webAuthnChallengeCookie: "passkey" },
        schema: { passkey: { modelName: "authPasskey" } },
      }),
      // Has to be the last one.
      nextCookies(),
    ],
  });
}

function start() {
  const auth = create();
  // Runs before the first request, which waits for the same promise. That request also reports it if this fails.
  auth.$context.then(({ adapter, internalAdapter }) => signUpOnce(adapter, internalAdapter)).catch(() => {});
  return auth;
}

let store: ReturnType<typeof create> | undefined;
export const identity = () => (store ??= start());
