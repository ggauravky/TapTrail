import "server-only";
import { db } from "@/lib/db";
import { hashKey } from "@/lib/keys/key";
import { may } from "@/lib/teams/roles";
import { personal, teamSpace, type Space } from "@/lib/teams/space";

export type Token = { id: string; name: string; canWrite: boolean; expiresAt: Date | null; lastUsedAt: Date | null; space: Space };

/**
 * Who stands behind a key, asked for every request, so revoking counts at once. Null for
 * a key that is wrong, and for one of a team whose maker is no longer an owner there.
 */
export async function findToken(key: string): Promise<Token | "expired" | "blocked" | null> {
  const row = await db().apiToken.findUnique({
    where: { hash: hashKey(key) },
    select: { id: true, name: true, ownerId: true, madeBy: true, canWrite: true, expiresAt: true, lastUsedAt: true, revokedAt: true, owner: { select: { blockedAt: true, deletedAt: true } } },
  });
  if (!row || row.revokedAt || row.owner.deletedAt) return null;
  if (row.expiresAt && row.expiresAt <= new Date()) return "expired";
  if (row.owner.blockedAt) return "blocked";
  const { id, name, canWrite, expiresAt, lastUsedAt } = row;
  if (row.ownerId === row.madeBy) return { id, name, canWrite, expiresAt, lastUsedAt, space: personal(row.madeBy) };
  const [space, maker] = await Promise.all([
    teamSpace(row.madeBy, row.ownerId),
    db().user.findUnique({ where: { id: row.madeBy }, select: { blockedAt: true, deletedAt: true } }),
  ]);
  if (!space || !may(space.role, "manage") || !maker || maker.deletedAt) return null;
  return maker.blockedAt ? "blocked" : { id, name, canWrite, expiresAt, lastUsedAt, space };
}
