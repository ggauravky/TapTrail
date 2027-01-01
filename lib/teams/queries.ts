import "server-only";
import { io } from "next/cache";
import { cache } from "react";
import { db } from "@/lib/db";
import { aboutWhom, readDetail, teamActions, type TeamAction } from "@/lib/teams/change";
import { may, type Role } from "@/lib/teams/roles";
import { teamSpace } from "@/lib/teams/space";

export type MyTeam = { id: string; name: string; role: Role };

/** The teams someone is in, in the order of the alphabet. */
export const myTeams = cache(async (userId: string): Promise<MyTeam[]> => {
  await io(); // See lib/db.ts.
  const rows = await db().teamMember.findMany({
    where: { userId, removedAt: null, team: { closedAt: null } },
    select: { role: true, team: { select: { id: true, name: true } } },
  });
  return rows.map(({ role, team }) => ({ ...team, role })).sort((a, b) => a.name.localeCompare(b.name));
});

const order: Record<Role, number> = { OWNER: 0, EDITOR: 1, VIEWER: 2 };

export type TeamView = {
  id: string;
  name: string;
  role: Role;
  blocked: boolean;
  links: number;
  /** Addresses only for owners: they invited them, and the others need no more than a name. */
  members: { id: string; name: string; email: string | null; role: Role; joined: string; you: boolean }[];
  /** Empty for everyone but owners. */
  invites: { id: string; email: string; role: Role; until: string }[];
  history: { id: string; who: string; did: string; detail: string | null; at: string }[];
};

/** Everything on the page of one team, or null for people who are not in it. */
export async function readTeam(userId: string, teamId: string): Promise<TeamView | null> {
  await io();
  const space = await teamSpace(userId, teamId);
  if (!space?.team) return null;
  const owner = may(space.role, "manage");
  const [rows, invites, events, links, row] = await Promise.all([
    db().teamMember.findMany({ where: { teamId, removedAt: null }, orderBy: { joinedAt: "asc" }, select: { userId: true, role: true, joinedAt: true } }),
    owner
      ? db().teamInvite.findMany({ where: { teamId, usedAt: null, revokedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" }, select: { id: true, email: true, role: true, expiresAt: true } })
      : [],
    owner ? db().teamEvent.findMany({ where: { teamId }, orderBy: { id: "desc" }, take: 30 }) : [],
    db().link.count({ where: { ownerId: teamId, deletedAt: null } }),
    db().user.findUnique({ where: { id: teamId }, select: { blockedAt: true } }),
  ]);
  const ids = [...new Set([...[...rows, ...events].map((entry) => entry.userId), ...events.flatMap(({ detail }) => aboutWhom(detail))])];
  const found = await db().authUser.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, email: true } });
  const people = new Map(found.map((person) => [person.id, person]));
  const nameOf = (id: string) => people.get(id)?.name.trim() || (owner && people.get(id)?.email) || "Someone";
  return {
    id: teamId,
    name: space.team.name,
    role: space.role,
    blocked: Boolean(row?.blockedAt),
    links,
    members: rows
      .map(({ userId: id, role, joinedAt }) => ({ id, name: nameOf(id), email: owner ? (people.get(id)?.email ?? null) : null, role, joined: joinedAt.toISOString(), you: id === userId }))
      .sort((a, b) => order[a.role] - order[b.role]),
    invites: invites.map(({ id, email, role, expiresAt }) => ({ id, email, role, until: expiresAt.toISOString() })),
    history: events.map(({ id, userId: who, action, detail, at }) => ({
      id, who: who === userId ? "You" : people.has(who) ? nameOf(who) : "A deleted account", did: teamActions[action as TeamAction] ?? action,
      detail: readDetail(detail, (one) => (people.has(one) ? nameOf(one) : "A deleted account")), at: at.toISOString(),
    })),
  };
}

export type InviteView = { team: string; role: Role; until: string; yours: boolean; invited: string; you: string; member: string | null };

/** "maya.r@example.com" as "m•••@example.com": whoever holds the link learns no address from it. */
const hidden = (email: string) => email.replace(/^(.)[^@]*/u, "$1•••");

/** What an invite says to whoever opens its link, or null when it is used, withdrawn or too old. */
export async function readInvite(userId: string, email: string, hash: string): Promise<InviteView | null> {
  await io();
  const invite = await db().teamInvite.findUnique({
    where: { hash },
    select: { email: true, role: true, expiresAt: true, usedAt: true, usedBy: true, revokedAt: true, team: { select: { id: true, name: true, closedAt: true } } },
  });
  if (!invite || invite.team.closedAt) return null;
  const mine = invite.usedBy === userId && (await teamSpace(userId, invite.team.id));
  if (!mine && (invite.usedAt || invite.revokedAt || invite.expiresAt <= new Date())) return null;
  return {
    team: invite.team.name, role: invite.role, until: invite.expiresAt.toISOString(), yours: email.toLowerCase() === invite.email,
    invited: hidden(invite.email), you: email, member: mine ? invite.team.id : null,
  };
}
