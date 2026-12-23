import "server-only";
import { clerkClient, type User } from "@clerk/nextjs/server";
import { listedEmail } from "@/lib/admin/emails";
import { env } from "@/lib/env";

export type Person = { id: string; email: string; isAdmin: boolean; joined: string };

export const isUserId = (id: string) => /^[A-Za-z0-9_-]{1,64}$/.test(id);

export function toPerson(user: User): Person {
  const email =
    user.primaryEmailAddress?.emailAddress ?? user.emailAddresses[0]?.emailAddress ?? "No email";
  return {
    id: user.id,
    email,
    isAdmin: listedEmail(env().ADMIN_EMAILS, user.emailAddresses, { allowTestAddresses: true }) !== null,
    joined: new Date(user.createdAt).toISOString(),
  };
}

/** Clerk's record of these users. Deleted accounts are simply absent. */
export async function findPeople(ids: string[]): Promise<Map<string, Person>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const { users } = await clerkClient();
  // Clerk answers at most 100 ids at a time.
  const groups = Array.from({ length: Math.ceil(unique.length / 100) }, (_, index) =>
    unique.slice(index * 100, (index + 1) * 100),
  );
  const pages = await Promise.all(groups.map((userId) => users.getUserList({ userId, limit: 100 })));
  return new Map(pages.flatMap(({ data }) => data.map((user) => [user.id, toPerson(user)])));
}
