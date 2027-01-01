import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/lib/generated/prisma/client";
import { updateCache } from "@/lib/links/cache";

type Tx = Prisma.TransactionClient;

/** What the history of a team says. Owners and admins read it. */
export const teamActions = {
  create: "made the team",
  rename: "renamed the team",
  invite: "invited someone",
  uninvite: "withdrew an invite",
  join: "joined",
  role: "changed a role",
  remove: "removed someone",
  leave: "left",
  close: "closed the team",
} as const;
export type TeamAction = keyof typeof teamActions;

export const logTeam = (tx: Tx, teamId: string, userId: string, action: TeamAction, detail?: string) =>
  tx.teamEvent.create({ data: { teamId, userId, action, detail: detail?.slice(0, 300) } });

/**
 * Lines about a person hold their id and not their address, so a deleted account leaves
 * no address behind. aboutWhom() reads it back.
 */
export const about = (userId: string, text = "") => `<${userId}> ${text}`.trim();
const PERSON = /^<([\w-]{1,64})> ?/;
export const aboutWhom = (detail: string | null): string[] => PERSON.exec(detail ?? "")?.slice(1) ?? [];
export const readDetail = (detail: string | null, nameOf: (id: string) => string): string | null =>
  detail?.replace(PERSON, (_, id: string) => `${nameOf(id)}, `).replace(/, $/, "") ?? null;

/**
 * Every change of a team begins here. It waits for writes in the team that have begun,
 * see hold(), and keeps others out until the end, so two owners cannot both be the last to leave.
 */
export async function lockTeam(tx: Tx, teamId: string): Promise<{ name: string } | null> {
  const [team] = await tx.$queryRaw<{ name: string }[]>`
    SELECT "name" FROM "Team" WHERE "id" = ${teamId} AND "closedAt" IS NULL FOR UPDATE`;
  return team ?? null;
}

/** Ask only after lockTeam(): then the answer stays true. */
export const memberOf = (tx: Tx, teamId: string, userId: string) =>
  tx.teamMember.findFirst({ where: { teamId, userId, removedAt: null }, select: { role: true } });

export const ownersOf = (tx: Tx, teamId: string) =>
  tx.teamMember.count({ where: { teamId, role: "OWNER", removedAt: null } });

/** A key of a team belongs to the owner who made it. It must not come back to life when they return. */
export const stopKeys = (tx: Tx, teamId: string, madeBy?: string) =>
  tx.apiToken.updateMany({ where: { ownerId: teamId, madeBy, revokedAt: null }, data: { revokedAt: new Date() } });

export async function endPlace(tx: Tx, teamId: string, userId: string): Promise<void> {
  await tx.teamMember.update({ where: { teamId_userId: { teamId, userId } }, data: { removedAt: new Date() } });
  await stopKeys(tx, teamId, userId);
}

/** Stops everything of a team and erases nothing. Clear the cache with stopTeamLinks() after it. */
export async function endTeam(tx: Tx, teamId: string, userId: string): Promise<void> {
  const now = new Date();
  await tx.team.update({ where: { id: teamId }, data: { closedAt: now } });
  await tx.user.update({ where: { id: teamId }, data: { deletedAt: now } });
  await tx.teamInvite.updateMany({ where: { teamId, usedAt: null, revokedAt: null }, data: { revokedAt: now } });
  await stopKeys(tx, teamId);
  await logTeam(tx, teamId, userId, "close");
}

export async function stopTeamLinks(teamId: string): Promise<boolean> {
  const links = await db().link.findMany({ where: { ownerId: teamId }, select: { code: true } });
  return updateCache(links.map(({ code }) => code), true);
}

/** Teams that would have members but no owner without this person. */
export async function teamsThatNeed(userId: string): Promise<string[]> {
  const rows = await db().team.findMany({
    where: {
      closedAt: null,
      members: { some: { userId, role: "OWNER", removedAt: null } },
      NOT: { members: { some: { userId: { not: userId }, role: "OWNER", removedAt: null } } },
      AND: { members: { some: { userId: { not: userId }, removedAt: null } } },
    },
    orderBy: { name: "asc" },
    select: { name: true },
  });
  return rows.map(({ name }) => name);
}

/** For an account that is being deleted: gives up every place, and closes teams that nobody else is in. */
export async function leaveAll(userId: string): Promise<void> {
  // Closed teams too, so a second try also clears the cache that the first one could not.
  const places = await db().teamMember.findMany({ where: { userId, removedAt: null }, select: { teamId: true } });
  for (const { teamId } of places) {
    const closed = await db().$transaction(async (tx) => {
      if (!(await lockTeam(tx, teamId))) return true;
      const me = await memberOf(tx, teamId, userId);
      if (!me) return false;
      if ((await tx.teamMember.count({ where: { teamId, removedAt: null } })) === 1) {
        await endTeam(tx, teamId, userId);
        return true;
      }
      if (me.role === "OWNER" && (await ownersOf(tx, teamId)) === 1) throw new Error("A team would be left without an owner");
      await endPlace(tx, teamId, userId);
      await logTeam(tx, teamId, userId, "leave");
      return false;
    });
    if (!closed) continue;
    if (!(await stopTeamLinks(teamId))) throw new Error("The cache still has links of a closed team");
    await db().teamMember.updateMany({ where: { teamId, userId, removedAt: null }, data: { removedAt: new Date() } });
  }
}
