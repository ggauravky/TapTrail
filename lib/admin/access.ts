import "server-only";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { cache } from "react";
import { listedEmail } from "@/lib/admin/emails";
import { currentUserId } from "@/lib/auth";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { reportError } from "@/lib/errors";

/**
 * The user's verified address if it is in ADMIN_EMAILS. Read from the database
 * every time, so a changed or removed address counts at once.
 */
export const adminEmail = cache(async (userId: string | null): Promise<string | null> => {
  const list = env().ADMIN_EMAILS;
  if (!userId || !list.trim()) return null;
  // Only ask on a real visit. Next.js cuts off requests that are still running
  // when a prefetch ends, and that would look like a failed check. Keep this
  // outside the try block, so a prefetch that ends here is not reported.
  await io();
  try {
    const user = await db().authUser.findUnique({ where: { id: userId }, select: { email: true, emailVerified: true } });
    return user && listedEmail(list, user);
  } catch (error) {
    await reportError("Admin check", error);
    return null;
  }
});

export type Admin = { id: string; email: string };

/**
 * Call it first in every admin page, route and action. Everyone else gets the
 * same 404 as for an address that does not exist.
 */
export async function requireAdmin(): Promise<Admin> {
  const userId = await currentUserId();
  const email = await adminEmail(userId);
  if (!userId || !email) notFound();
  return { id: userId, email };
}
