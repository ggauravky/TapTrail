import "server-only";
import { auth } from "@clerk/nextjs/server";

/**
 * Returns the signed-in user's Clerk ID, or sends signed-out visitors to
 * sign-in. Call it next to every read or write of a user's data.
 */
export async function requireUserId(): Promise<string> {
  const { userId } = await auth.protect();
  return userId;
}
