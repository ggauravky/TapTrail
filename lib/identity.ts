import "server-only";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { generateId } from "better-auth";
import { betterAuth } from "better-auth/minimal";
import { nextCookies } from "better-auth/next-js";
import { z } from "zod";
import { stopAccount } from "@/lib/accounts/delete";
import { appUrl } from "@/lib/app-url";
import { db } from "@/lib/db";
import { COOKIE_PREFIX, SESSION_DAYS } from "@/lib/sign-in/paths";

/**
 * Signing in, with Google only. Better Auth does all of it: the way to Google and
 * back, the session and its cookie. Asked for on first use, so a build needs no
 * secrets, and separate from lib/env.ts, so short links work without these.
 */

const settings = z.object({
  BETTER_AUTH_SECRET: z.string().min(32),
  GOOGLE_CLIENT_ID: z.string().min(1),
  GOOGLE_CLIENT_SECRET: z.string().min(1),
});

/** Google's tokens could read more about a person later. We never need them again. */
const withoutTokens = { accessToken: null, refreshToken: null, idToken: null, accessTokenExpiresAt: null, refreshTokenExpiresAt: null };

function create() {
  const found = settings.safeParse(process.env);
  if (!found.success) {
    throw new Error(`Missing or invalid environment variables: ${found.error.issues.map((issue) => issue.path.join(".")).join(", ")}`);
  }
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
      // An account that came from Clerk is connected the first time, only when both
      // Google and our own record say that its email is verified. Do not add
      // `trustedProviders` here: it would skip the first half of that check.
      accountLinking: { enabled: true, requireLocalEmailVerified: true, updateUserInfoOnLink: true },
    },
    verification: { modelName: "authVerification" },
    databaseHooks: {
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
    onAPIError: { errorURL: "/sign-in" },
    telemetry: { enabled: false },
    plugins: [nextCookies()],
  });
}

let store: ReturnType<typeof create> | undefined;
export const identity = () => (store ??= create());
