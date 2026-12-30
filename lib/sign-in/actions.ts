"use server";

import { isAPIError } from "better-auth/api";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireUserId } from "@/lib/auth";
import { env } from "@/lib/env";
import { reportError } from "@/lib/errors";
import { identity } from "@/lib/identity";
import { allowed } from "@/lib/security/rate-limit";
import { clientIp, visitorHash } from "@/lib/security/visitor";
import { HINT_COOKIE, safeNext, signInPath, START } from "@/lib/sign-in/paths";

/** The key lives only in Redis, for ten minutes. Without Redis people can still sign in: Google has limits of its own. */
async function tooMany(from: Headers): Promise<boolean> {
  try {
    const network = visitorHash(env().VISITOR_HASH_SECRET, { scope: "sign-in", day: "", ip: clientIp(from), agent: "" });
    return !(await allowed("signIn", network));
  } catch (error) {
    await reportError("Sign-in limit", error);
    return false;
  }
}

/** Goes to Google. Signing up is the same: Better Auth makes an account when there is none yet. */
export async function startSignIn(data: FormData): Promise<void> {
  const next = safeNext(data.get("next"));
  const back = signInPath(next);
  const failed = (code: string) => `${back}${back.includes("?") ? "&" : "?"}error=${code}`;
  const from = await headers();
  if (await tooMany(from)) redirect(failed("too_many"));

  let google: string | undefined;
  try {
    const reply = await identity().api.signInSocial({
      body: { provider: "google", callbackURL: next ?? START, errorCallbackURL: back },
      headers: from,
    });
    google = reply.url;
  } catch (error) {
    await reportError("Start sign-in", error);
  }
  redirect(google ?? failed("unavailable"));
}

export async function signOut(): Promise<void> {
  await identity().api.signOut({ headers: await headers() });
  (await cookies()).delete(HINT_COOKIE);
  redirect("/");
}

/** Ends every session of this account, on this device too. */
export async function signOutEverywhere(): Promise<void> {
  await requireUserId();
  await identity().api.revokeSessions({ headers: await headers() });
  await signOut();
}

export type DeleteState = { message?: string; signInAgain?: boolean; at?: number };

/**
 * Better Auth asks for a sign-in from the last day, stops the links (`beforeDelete`
 * in lib/identity.ts) and only then removes the account.
 */
export async function deleteAccount(): Promise<DeleteState> {
  await requireUserId();
  try {
    await identity().api.deleteUser({ body: {}, headers: await headers() });
  } catch (error) {
    if (isAPIError(error) && error.body?.code === "SESSION_EXPIRED") return { signInAgain: true, at: Date.now() };
    await reportError("Delete account", error);
    return { message: "TapTrail could not delete the account. Try again in a moment.", at: Date.now() };
  }
  (await cookies()).delete(HINT_COOKIE);
  redirect("/");
}
