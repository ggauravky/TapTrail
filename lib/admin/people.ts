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

export const isTeamId = (id: string) => /^team_[a-z0-9-]{36}$/.test(id);

/** What to call the owners of links and keys: an address, or the name of a team. Deleted accounts are absent. */
export async function findOwners(ids: string[]): Promise<Map<string, string>> {
  const teams = [...new Set(ids)].filter(isTeamId);
  const [people, rows] = await Promise.all([
    findPeople(ids.filter((id) => !isTeamId(id))),
    teams.length > 0 ? db().team.findMany({ where: { id: { in: teams } }, select: { id: true, name: true } }) : [],
  ]);
  return new Map([...[...people.values()].map(({ id, email }) => [id, email] as const), ...rows.map(({ id, name }) => [id, `${name} (team)`] as const)]);
}
