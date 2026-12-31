"use server";

import { isAPIError } from "better-auth/api";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireUserId } from "@/lib/auth";
import { env } from "@/lib/env";
import { reportError } from "@/lib/errors";
import { identity } from "@/lib/identity";
import { clientNetwork } from "@/lib/security/network";
import { allowed } from "@/lib/security/rate-limit";
import { visitorHash } from "@/lib/security/visitor";
import { appQuery } from "@/lib/sign-in/app-query";
import { ALLOW_PAGE, HINT_COOKIE, safeNext, signInPath, START } from "@/lib/sign-in/paths";

/** The key lives only in Redis, for ten minutes. Without Redis people can still sign in: Google has limits of its own. */
async function tooMany(from: Headers): Promise<boolean> {
  try {
    const network = visitorHash(env().VISITOR_HASH_SECRET, { scope: "sign-in", day: "", ip: clientNetwork(from), agent: "" });
    return !(await allowed("signIn", network));
  } catch (error) {
    await reportError("Sign-in limit", error);
    return false;
  }
}

/** Goes to Google. Signing up is the same: Better Auth makes an account when there is none yet. For an app, it then goes on to the app's question. */
export async function startSignIn(data: FormData): Promise<void> {
  const next = safeNext(data.get("next"));
  const asked = data.get("app");
  const app = typeof asked === "string" && asked.length <= 8000 ? appQuery(new URLSearchParams(asked)) : null;
  const back = app ? `/sign-in?${app}` : signInPath(next);
  const failed = (code: string) => `${back}${back.includes("?") ? "&" : "?"}error=${code}`;
  const from = await headers();
  if (await tooMany(from)) redirect(failed("too_many"));

  let google: string | undefined;
  try {
    const reply = await identity().api.signInSocial({
      body: { provider: "google", callbackURL: next ?? START, errorCallbackURL: back, ...(app && { oauth_query: app }) },
      headers: from,
    });
    google = reply.url;
  } catch (error) {
    if (isAPIError(error) && error.body?.error === "invalid_signature") redirect(`${ALLOW_PAGE}?error=expired`);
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
