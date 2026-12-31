import "server-only";
import { io } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/lib/db";
import { identity } from "@/lib/identity";
import { CLOSED_PAGE } from "@/lib/sign-in/paths";

export type SignedIn = { id: string; name: string; email: string; image: string | null; joined: Date; /** When this session began. */ since: Date };
/** `closed`: signed in, but only allowed to delete the account. */
export type Visitor = SignedIn & { closed: "blocked" | "deleted" | null };

/** The person behind these headers, asked from the database, so signing out counts at once everywhere. */
export async function userOf(from: Headers): Promise<SignedIn | null> {
  const found = await identity().api.getSession({ headers: from });
  if (!found) return null;
  const { id, name, email, image, createdAt } = found.user;
  return { id, name, email, image: image ?? null, joined: createdAt, since: found.session.createdAt };
}

/** The same, and whether the account was blocked or its deletion stopped halfway. */
export async function visitorOf(from: Headers): Promise<Visitor | null> {
  const user = await userOf(from);
  if (!user) return null;
  // People without links may have no row yet.
  const row = await db().user.findUnique({ where: { id: user.id }, select: { blockedAt: true, deletedAt: true } });
  return { ...user, closed: row?.blockedAt ? "blocked" : row?.deletedAt ? "deleted" : null };
}

/**
 * Whoever is signed in, blocked people too. Only for the page where they see that and
 * delete their account. Asked once for each request, however many parts of a page need it.
 */
export const visitor = cache(async (): Promise<Visitor | null> => {
  await io();
  return visitorOf(await headers());
});

/** Whoever is signed in and may use TapTrail, or null. Blocked people count as nobody here. */
export async function currentUser(): Promise<SignedIn | null> {
  const user = await visitor();
  return user?.closed ? null : user;
}

export const currentUserId = async (): Promise<string | null> => (await currentUser())?.id ?? null;

/** The signed-in person. Blocked people go to their own page, and everyone else to `signIn`. */
export async function requireUser(signIn = "/sign-in"): Promise<SignedIn> {
  const user = await visitor();
  if (!user) redirect(signIn);
  if (user.closed) redirect(CLOSED_PAGE);
  return user;
}

/**
 * Returns the signed-in user's ID, or sends signed-out visitors to sign-in.
 * Call it next to every read or write of a user's data. The sign-in page asks the
 * same question before it sends anyone back, so the two can never disagree and loop.
 */
export const requireUserId = async (): Promise<string> => (await requireUser()).id;
