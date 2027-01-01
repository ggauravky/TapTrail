import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { currentUserId, requireUserId } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Prisma } from "@/lib/generated/prisma/client";
import { may, SPACE_COOKIE, type Need, type Role } from "@/lib/teams/roles";
import { PERSONAL } from "@/lib/teams/shown";

/**
 * Whose links someone works with. `id` owns the data: the person, or a team, which has a
 * row in User too. `userId` is always the person, for limits and for who did it.
 */
export type Space = { id: string; userId: string; role: Role; team: { id: string; name: string } | null };

export const personal = (userId: string): Space => ({ id: userId, userId, role: "OWNER", team: null });
export const canEdit = (space: Space) => may(space.role, "edit");

/** The person's place in a team, or null when they have none, or the team was closed. */
export async function teamSpace(userId: string, teamId: string): Promise<Space | null> {
  const row = await db().teamMember.findUnique({
    where: { teamId_userId: { teamId, userId } },
    select: { role: true, removedAt: true, team: { select: { id: true, name: true, closedAt: true } } },
  });
  if (!row || row.removedAt || row.team.closedAt) return null;
  return { id: teamId, userId, role: row.role, team: { id: teamId, name: row.team.name } };
}

/** The team that this browser chose, or an empty text. Only a wish: teamSpace() checks it. */
async function chosen(): Promise<string> {
  const cookies = (await headers()).get("cookie") ?? "";
  const value = cookies.split(/;\s*/).find((part) => part.startsWith(`${SPACE_COOKIE}=`))?.slice(SPACE_COOKIE.length + 1) ?? "";
  return /^team_[a-z0-9-]{36}$/.test(value) ? value : "";
}

/** Asked from the database for every request, so a removed member or a new role counts at once. */
const find = cache(async (userId: string): Promise<Space | null> => {
  const teamId = await chosen();
  return teamId ? teamSpace(userId, teamId) : personal(userId);
});

/** Null when the chosen team is not theirs any more. For the header, which must never send anyone away. */
export async function currentSpace(): Promise<Space | null> {
  const userId = await currentUserId();
  return userId ? find(userId) : null;
}

/** For addresses that answer with a file or JSON: null means "no". */
export async function spaceFor(need: Need): Promise<Space | null> {
  const space = await currentSpace();
  return space && may(space.role, need) ? space : null;
}

/**
 * The space of this request, for pages. Call it next to every read or write
 * of links, campaigns and QR codes. Someone who lost their place never falls back to
 * their own links in silence: a link meant for the team would end up there.
 */
export async function requireSpace(need: Need = "view"): Promise<Space> {
  const space = await find(await requireUserId());
  if (!space) redirect("/dashboard/teams?lost=team");
  if (!may(space.role, need)) redirect("/dashboard/teams?lost=role");
  return space;
}

const SWITCHED = "You switched between your own links and a team in another tab. Check where you are at the top, then try again.";
const LOST = "You are not in this team any more, or it was closed. Choose another place at the top.";

/**
 * The same for actions, which answer with a message. `shown` is the space that the form
 * was opened in, see lib/teams/shown.ts: with another one chosen since, a new link would land in the wrong place.
 */
export async function actingSpace(need: Need = "edit", shown?: FormDataEntryValue | null): Promise<Space | { refused: string }> {
  const space = await find(await requireUserId());
  if (!space) return { refused: LOST };
  if (!may(space.role, need)) return { refused: DENIED };
  return shown && shown !== (space.team?.id ?? PERSONAL) ? { refused: SWITCHED } : space;
}

export const DENIED = "You may not change this any more. Ask an owner of the team.";
/** Its message goes to the person. */
export class Denied extends Error {
  constructor() {
    super(DENIED);
  }
}

/**
 * Call inside the transaction that writes. It asks again and keeps the answer true until
 * the end: removing someone, or changing their role, waits for a write that has begun.
 */
export async function hold(tx: Prisma.TransactionClient, space: Space, need: Need = "edit"): Promise<void> {
  if (!space.team) return;
  // Changes of a team lock this row too, see lockTeam(). The place is read after it, not
  // with it: a query that had to wait would still answer with what was true before.
  const [team] = await tx.$queryRaw<unknown[]>`SELECT 1 FROM "Team" WHERE "id" = ${space.id} AND "closedAt" IS NULL FOR SHARE`;
  const place = team ? await tx.teamMember.findFirst({ where: { teamId: space.id, userId: space.userId, removedAt: null }, select: { role: true } }) : null;
  if (!place || !may(place.role, need)) throw new Denied();
}
