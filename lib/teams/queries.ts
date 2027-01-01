import "server-only";
import { io } from "next/cache";
import { cache } from "react";
import { db } from "@/lib/db";
import type { Role } from "@/lib/teams/roles";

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
