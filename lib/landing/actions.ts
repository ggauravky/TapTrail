"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireUserId } from "@/lib/auth";
import { reportError } from "@/lib/errors";
import { forgetPending, keepPending, readPending, type Pending } from "@/lib/landing/pending";
import type { FormState } from "@/lib/links/actions";
import { readDestination } from "@/lib/links/checks";
import { checkBrowser, findSubmitted, OFFLINE, text } from "@/lib/links/create";
import { makeLink } from "@/lib/links/make";
import { checkAlias } from "@/lib/links/name-rules";
import { isLinkId } from "@/lib/links/queries";
import { shortUrl } from "@/lib/links/short-url";
import { tooManySignIns } from "@/lib/sign-in/limit";
import { HINT_COOKIE, PENDING_PAGE, signInPath } from "@/lib/sign-in/paths";
import { personal } from "@/lib/teams/space";

/** From the box on the landing page to the popup on the dashboard. */

export type Kept = { /** The page to go on with. */ to?: string; message?: string; errors?: { address?: string; name?: string } };

/** Keeps the address until somebody is signed in. Makes no link, and asks nobody about the address yet. */
export async function keepLink(data: FormData): Promise<Kept> {
  if (await tooManySignIns(await headers(), "paste")) {
    return { message: "Many links came from your network just now. Wait a few minutes, then try again." };
  }
  const address = readDestination(text(data, "address"));
  const own = text(data, "own") === "1";
  const name = text(data, "name").trim() ? checkAlias(text(data, "name")) : null;
  // A suggestion that does not work is no mistake of the visitor: the link gets a random code.
  const badName = own && name && !name.ok ? name.error : undefined;
  if (!address.ok || badName) return { errors: { address: address.ok ? undefined : address.error, name: badName } };

  await keepPending({ key: randomUUID(), address: address.value, alias: name?.ok ? name.value : "", own });
  // Only a guess. The dashboard sends people without a session to the sign-in page, with the same way back.
  return { to: (await cookies()).has(HINT_COOKIE) ? PENDING_PAGE : signInPath(PENDING_PAGE) };
}

/** The same for a form that is sent without scripts. */
export async function keepLinkPlain(_: Kept, data: FormData): Promise<Kept> {
  const kept = await keepLink(data);
  if (kept.to) redirect(kept.to as never);
  return kept;
}

export async function openPending(): Promise<{ pending: Pending | null }> {
  await requireUserId();
  return { pending: await readPending() };
}

export type PendingMade = { id: string; short: string; /** The suggested name that was taken. */ taken?: string };
export type PendingReply = { made: PendingMade } | { refused: FormState } | { gone: true };

/** Makes the link that waits, among the person's own links. Every try gives the same one. */
export async function makePending(data: FormData): Promise<PendingReply> {
  const userId = await requireUserId();
  const pending = await readPending();
  if (!pending) return madeBefore(userId, text(data, "requestKey"));

  const { key, address, alias, own } = pending;
  const made = await makeLink(
    personal(userId),
    { destination: address, alias, options: new FormData(), requestKey: key },
    { limits: ["createMinute", "createDay"], last: () => checkBrowser(userId, data), spare: !own },
  );
  if ("refused" in made) return { refused: { ...made.refused, at: Date.now() } };
  await forgetPending();
  revalidatePath("/dashboard", "layout");
  return { made: { id: made.id, short: shortUrl(made.code), taken: alias && made.code !== alias ? alias : undefined } };
}

/** Another tab was faster, and its link is this one too. */
async function madeBefore(userId: string, key: string): Promise<PendingReply> {
  if (!isLinkId(key)) return { gone: true };
  try {
    const link = await findSubmitted(userId, key);
    return link && !link.deletedAt ? { made: { id: link.id, short: shortUrl(link.code) } } : { gone: true };
  } catch (error) {
    await reportError("Find pasted link", error);
    return { refused: { message: OFFLINE, at: Date.now() } };
  }
}

/** The person closed the popup, or made the link with the form. */
export async function dropPending(): Promise<void> {
  await requireUserId();
  await forgetPending();
}
