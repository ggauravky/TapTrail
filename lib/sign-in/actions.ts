"use server";

import { isAPIError } from "better-auth/api";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { visitor, type Visitor } from "@/lib/auth";
import { env } from "@/lib/env";
import { reportError } from "@/lib/errors";
import { identity } from "@/lib/identity";
import { appQuery } from "@/lib/sign-in/app-query";
import { tooManySignIns } from "@/lib/sign-in/limit";
import { teamsThatNeed } from "@/lib/teams/change";
import { ALLOW_PAGE, HINT_COOKIE, safeNext, signInPath, START } from "@/lib/sign-in/paths";

/** Goes to Google. Signing up is the same: Better Auth makes an account when there is none yet. For an app, it then goes on to the app's question. */
export async function startSignIn(data: FormData): Promise<void> {
  const next = safeNext(data.get("next"));
  const asked = data.get("app");
  const app = typeof asked === "string" && asked.length <= 8000 ? appQuery(new URLSearchParams(asked)) : null;
  const back = app ? `/sign-in?${app}` : signInPath(next);
  const failed = (code: string) => `${back}${back.includes("?") ? "&" : "?"}error=${code}`;
  const from = await headers();
  if (await tooManySignIns(from, "signIn")) redirect(failed("too_many"));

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

/** Blocked people as well: leaving and deleting the account are what they can still do. */
async function needPerson(): Promise<Visitor> {
  return (await visitor()) ?? redirect("/sign-in");
}

/** Ends every session of this account, on this device too. */
export async function signOutEverywhere(): Promise<void> {
  await needPerson();
  await identity().api.revokeSessions({ headers: await headers() });
  await signOut();
}

export type DeleteState = { message?: string; signInAgain?: boolean; at?: number };

/**
 * Better Auth asks for a sign-in from the last day, stops the links (`beforeDelete`
 * in lib/identity.ts) and only then removes the account.
 */
export async function deleteAccount(): Promise<DeleteState> {
  const person = await needPerson();
  try {
    const [team] = await teamsThatNeed(person.id);
    if (team) {
      const contact = env().CONTACT_EMAIL;
      const way = person.closed
        ? `Write to ${contact ?? "TapTrail"} first, so it gets another owner.`
        : "Make someone else an owner first, or close the team, under Teams in the menu.";
      return { message: `You are the only owner of the team “${team}”, and others are in it. ${way}`, at: Date.now() };
    }
    await identity().api.deleteUser({ body: {}, headers: await headers() });
  } catch (error) {
    if (isAPIError(error) && error.body?.code === "SESSION_EXPIRED") return { signInAgain: true, at: Date.now() };
    await reportError("Delete account", error);
    return { message: "TapTrail could not delete the account. Try again in a moment.", at: Date.now() };
  }
  (await cookies()).delete(HINT_COOKIE);
  redirect("/");
}
