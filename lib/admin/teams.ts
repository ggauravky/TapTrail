import "server-only";
import { io } from "next/cache";
import { findPeople, matching } from "@/lib/admin/people";
import { PAGE } from "@/lib/admin/queries";
import { db } from "@/lib/db";
import type { Prisma } from "@/lib/generated/prisma/client";
import { aboutWhom, readDetail, teamActions, type TeamAction } from "@/lib/teams/change";
import type { Role } from "@/lib/teams/roles";

export type AdminTeam = {
  id: string;
  name: string;
  state: "open" | "blocked" | "closed";
  made: string;
  links: number;
  clicks: number;
  openInvites: number;
  keys: number;
  members: { id: string; email: string; role: Role }[];
  history: { id: string; who: string; did: string; detail: string | null; at: string }[];
};

/** `before` is when the last team of the page before was made. */
export async function searchTeams(query: string, only: "all" | "blocked" | "closed", before: string) {
  await io();
  const text = query.trim().slice(0, 200);
  const where: Prisma.TeamWhereInput[] = [];
  if (/^team_[a-z0-9-]{36}$/.test(text)) where.push({ id: text });
  else if (text.includes("@")) {
    const found = await db().authUser.findMany({ where: matching(text), take: 100, select: { id: true } });
    where.push({ members: { some: { removedAt: null, userId: { in: found.map((user) => user.id) } } } });
  } else if (text) where.push({ name: { contains: text, mode: "insensitive" } });
  if (only === "blocked") where.push({ user: { blockedAt: { not: null } } });
  if (only === "closed") where.push({ closedAt: { not: null } });
  const total = await db().team.count({ where: { AND: where } });
  const since = Date.parse(before);
  if (!Number.isNaN(since)) where.push({ createdAt: { lt: new Date(since) } });
  const now = new Date();
  const rows = await db().team.findMany({
    where: { AND: where },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: PAGE + 1,
    select: {
      id: true, name: true, createdAt: true, closedAt: true,
      user: { select: { blockedAt: true } },
      members: { where: { removedAt: null }, orderBy: { joinedAt: "asc" }, select: { userId: true, role: true } },
      events: { orderBy: { id: "desc" }, take: 10 },
      _count: { select: { invites: { where: { usedAt: null, revokedAt: null, expiresAt: { gt: now } } } } },
    },
  });
  const shown = rows.slice(0, PAGE);
  const ids = shown.map(({ id }) => id);
  const [people, sums, keys] = await Promise.all([
    findPeople(shown.flatMap((team) => [...[...team.members, ...team.events].map((entry) => entry.userId), ...team.events.flatMap(({ detail }) => aboutWhom(detail))])),
    db().link.groupBy({ by: ["ownerId"], where: { ownerId: { in: ids } }, _count: { _all: true }, _sum: { totalClicks: true } }),
    db().apiToken.groupBy({ by: ["ownerId"], where: { ownerId: { in: ids }, revokedAt: null }, _count: { _all: true } }),
  ]);
  const sumOf = new Map(sums.map((row) => [row.ownerId, row]));
  const keysOf = new Map(keys.map((row) => [row.ownerId, row._count._all]));
  const emailOf = (id: string) => people.get(id)?.email ?? "Deleted account";
  return {
    total,
    next: rows.length > PAGE ? shown[PAGE - 1].createdAt.toISOString() : null,
    teams: shown.map((team): AdminTeam => ({
      id: team.id,
      name: team.name,
      state: team.closedAt ? "closed" : team.user.blockedAt ? "blocked" : "open",
      made: team.createdAt.toISOString(),
      links: sumOf.get(team.id)?._count._all ?? 0,
      clicks: sumOf.get(team.id)?._sum.totalClicks ?? 0,
      openInvites: team._count.invites,
      keys: keysOf.get(team.id) ?? 0,
      members: team.members.map(({ userId, role }) => ({ id: userId, email: emailOf(userId), role })),
      history: team.events.map(({ id, userId, action, detail, at }) => ({ id, who: emailOf(userId), did: teamActions[action as TeamAction] ?? action, detail: readDetail(detail, emailOf), at: at.toISOString() })),
    })),
  };
}
