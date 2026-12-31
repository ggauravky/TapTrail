"use server";

import { isAPIError } from "better-auth/api";
import type { AuthenticationResponseJSON, PublicKeyCredentialCreationOptionsJSON, PublicKeyCredentialRequestOptionsJSON, RegistrationResponseJSON } from "@simplewebauthn/browser";
import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { z } from "zod";
import { siteUrl } from "@/lib/app-url";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { reportError } from "@/lib/errors";
import { identity } from "@/lib/identity";
import { note } from "@/lib/security/events";
import { allowed } from "@/lib/security/rate-limit";
import { appQuery } from "@/lib/sign-in/app-query";
import { isSafeReturn } from "@/lib/sign-in/app-request";
import { tooManySignIns } from "@/lib/sign-in/limit";
import { PASSKEY_NAME_MAX, PASSKEYS_MAX, type PasskeyProblem } from "@/lib/sign-in/passkeys";
import { ALLOW_PAGE, HINT_COOKIE, isFresh, safeNext, SESSION_DAYS, START } from "@/lib/sign-in/paths";

/**
 * Passkeys without any open address: the pages call these actions, and Better Auth's
 * official plugin does all checks. Blocked people may sign in, like with Google,
 * and then only reach the page that says so.
 */

type Failed = { problem: PasskeyProblem };

/** The shape of what the browser answers. The plugin reads what is inside and checks its signature. */
const browserAnswer = z.object({
  id: z.string().min(1).max(2000),
  rawId: z.string().min(1).max(2000),
  type: z.literal("public-key"),
  response: z.record(z.string(), z.unknown()),
  clientExtensionResults: z.record(z.string(), z.unknown()),
  authenticatorAttachment: z.string().max(30).nullish(),
}).refine((value) => JSON.stringify(value).length < 50_000);
const passkeyId = z.string().regex(/^[\w-]{1,64}$/);
const passkeyName = z.string().transform((name) => name.replace(/[\p{C}\s]+/gu, " ").trim()).pipe(z.string().min(1).max(PASSKEY_NAME_MAX));

export async function startPasskeySignIn(): Promise<{ options: PublicKeyCredentialRequestOptionsJSON } | Failed> {
  const from = await headers();
  if (await tooManySignIns(from, "passkey")) return { problem: "busy" };
  try {
    return { options: await identity().api.generatePasskeyAuthenticationOptions({ headers: from }) };
  } catch (error) {
    await reportError("Start passkey sign-in", error);
    return { problem: "failed" };
  }
}

/** Answers with the page to open. For an app, Better Auth says where to go, as after Google. */
export async function finishPasskeySignIn(given: AuthenticationResponseJSON, to: { next?: string | null; app?: string | null }): Promise<{ url: string } | Failed> {
  const shape = browserAnswer.safeParse(given);
  const way = z.object({ next: z.string().max(300).nullish(), app: z.string().max(8000).nullish() }).safeParse(to);
  if (!shape.success || !way.success) return { problem: "failed" };
  const app = way.data.app ? appQuery(new URLSearchParams(way.data.app)) : null;
  try {
    const reply: unknown = await identity().api.verifyPasskeyAuthentication({
      body: { response: given, ...(app && { oauth_query: app }) },
      headers: await headers(),
    });
    (await cookies()).set(HINT_COOKIE, "1", { path: "/", maxAge: SESSION_DAYS * 86_400, sameSite: "lax", secure: siteUrl().protocol === "https:" });
    if (!app) return { url: safeNext(way.data.next) ?? START };
    const onward = z.object({ url: z.string() }).safeParse(reply);
    const url = onward.success ? new URL(onward.data.url, siteUrl()).href : "";
    if (!isSafeReturn(url)) throw new Error("No safe way back to the app after a passkey");
    return { url };
  } catch (error) {
    if (!isAPIError(error) || error.statusCode >= 500) {
      await reportError("Passkey sign-in", error);
      return { problem: "failed" };
    }
    if (error.body?.error === "invalid_signature") return { url: `${ALLOW_PAGE}?error=expired` };
    // The page was open for more than five minutes. Nobody did anything wrong.
    if (error.body?.code === "CHALLENGE_NOT_FOUND") return { problem: "expired" };
    note("passkeyFailed");
    return { problem: error.body?.code === "PASSKEY_NOT_FOUND" ? "unknown" : "failed" };
  }
}

/** Every change needs a sign-in from the last day. A borrowed computer that is still signed in is not enough. */
async function mayChange(): Promise<{ id: string } | Failed> {
  const user = await requireUser();
  if (!isFresh(user.since)) return { problem: "again" };
  try {
    return (await allowed("passkeyChange", user.id)) ? { id: user.id } : { problem: "busy" };
  } catch (error) {
    await reportError("Passkey limit", error);
    return { problem: "failed" };
  }
}

async function change<T extends object>(where: string, work: (userId: string) => Promise<T | Failed>): Promise<T | Failed> {
  const may = await mayChange();
  if ("problem" in may) return may;
  try {
    return await work(may.id);
  } catch (error) {
    if (isAPIError(error) && error.body?.code === "CHALLENGE_NOT_FOUND") return { problem: "expired" };
    await reportError(where, error);
    return { problem: "failed" };
  }
}

const isFull = async (userId: string) => (await db().authPasskey.count({ where: { userId } })) >= PASSKEYS_MAX;

export async function startPasskey(): Promise<{ options: PublicKeyCredentialCreationOptionsJSON } | Failed> {
  return change("Start a passkey", async (userId) => {
    if (await isFull(userId)) return { problem: "full" };
    return { options: await identity().api.generatePasskeyRegistrationOptions({ query: {}, headers: await headers() }) };
  });
}

export async function savePasskey(given: RegistrationResponseJSON): Promise<{ id: string; name: string } | Failed> {
  if (!browserAnswer.safeParse(given).success) return { problem: "failed" };
  return change("Save a passkey", async (userId) => {
    if (await isFull(userId)) return { problem: "full" };
    const { id, name } = await identity().api.verifyPasskeyRegistration({ body: { response: given }, headers: await headers() });
    revalidatePath("/dashboard/account");
    return { id, name: name ?? "Passkey" };
  });
}

export async function renamePasskey(id: string, name: string): Promise<{ ok: true } | Failed> {
  const found = z.object({ id: passkeyId, name: passkeyName }).safeParse({ id, name });
  if (!found.success) return { problem: "name" };
  return change("Rename a passkey", async (userId) => {
    const { count } = await db().authPasskey.updateMany({ where: { id: found.data.id, userId }, data: { name: found.data.name } });
    revalidatePath("/dashboard/account");
    return count > 0 ? { ok: true } : { problem: "gone" };
  });
}

/** Erased for good, unlike links: an old key to an account is of no use to anyone but a thief. */
export async function removePasskey(id: string): Promise<{ ok: true } | Failed> {
  const found = passkeyId.safeParse(id);
  if (!found.success) return { problem: "failed" };
  return change("Remove a passkey", async (userId) => {
    // Gone already means that it was removed in another tab, which is what they wanted.
    await db().authPasskey.deleteMany({ where: { id: found.data, userId } });
    revalidatePath("/dashboard/account");
    return { ok: true };
  });
}
