import "server-only";
import { listedEmail } from "@/lib/admin/emails";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import type { Prisma } from "@/lib/generated/prisma/client";

export type Person = { id: string; email: string; isAdmin: boolean; joined: string };

export const isUserId = (id: string) => /^[A-Za-z0-9_-]{1,64}$/.test(id);

export const personFields = { id: true, email: true, emailVerified: true, createdAt: true } satisfies Prisma.AuthUserSelect;
type Row = Prisma.AuthUserGetPayload<{ select: typeof personFields }>;

export const toPerson = (user: Row): Person => ({
  id: user.id,
  email: user.email,
  isAdmin: listedEmail(env().ADMIN_EMAILS, user) !== null,
  joined: user.createdAt.toISOString(),
});

/** Finds people by a part of their address or name, or by their whole id. */
export const matching = (text: string): Prisma.AuthUserWhereInput => ({
  OR: [
    { email: { contains: text, mode: "insensitive" } },
    { name: { contains: text, mode: "insensitive" } },
    { id: text },
  ],
});

/** Who these ids belong to. Deleted accounts are simply absent. */
export async function findPeople(ids: string[]): Promise<Map<string, Person>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const rows = await db().authUser.findMany({ where: { id: { in: unique } }, select: personFields });
  return new Map(rows.map((row) => [row.id, toPerson(row)]));
}
