import "server-only";
import { io } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { identity } from "@/lib/identity";

export type SignedIn = { id: string; name: string; email: string; image: string | null; joined: Date };

/** The person behind these headers, asked from the database, so signing out counts at once everywhere. */
export async function userOf(from: Headers): Promise<SignedIn | null> {
  const found = await identity().api.getSession({ headers: from });
  if (!found) return null;
  const { id, name, email, image, createdAt } = found.user;
  return { id, name, email, image: image ?? null, joined: createdAt };
}

/** Whoever is signed in, or null. Asked once for each request, however many parts of a page need it. */
export const currentUser = cache(async (): Promise<SignedIn | null> => {
  await io();
  return userOf(await headers());
});

export const currentUserId = async (): Promise<string | null> => (await currentUser())?.id ?? null;

/** The signed-in person, or the sign-in page for everyone else. */
export const requireUser = async (): Promise<SignedIn> => (await currentUser()) ?? redirect("/sign-in");

/**
 * Returns the signed-in user's ID, or sends signed-out visitors to sign-in.
 * Call it next to every read or write of a user's data. The sign-in page asks the
 * same question before it sends anyone back, so the two can never disagree and loop.
 */
export const requireUserId = async (): Promise<string> => (await requireUser()).id;
