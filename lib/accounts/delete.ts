import "server-only";
import { refreshPages } from "@/lib/bio/cache";
import { db } from "@/lib/db";
import { blockCache } from "@/lib/links/cache";
import { leaveAll } from "@/lib/teams/change";

/**
 * Stops every link of an account that no longer exists. The links are kept, so
 * nobody else can take over a name that is already printed or shared. Safe to
 * run twice. Throws when something is not done yet, so the caller tries again.
 */
export async function stopAccount(userId: string): Promise<void> {
  // The row is made even for people without links: a session can outlive its account by a minute.
  await db().user.createMany({ data: { id: userId }, skipDuplicates: true });
  // First, because it may refuse: a team with members never loses its last owner.
  await leaveAll(userId);
  await db().user.updateMany({ where: { id: userId, deletedAt: null }, data: { deletedAt: new Date() } });
  await db().apiToken.updateMany({ where: { ownerId: userId, revokedAt: null }, data: { revokedAt: new Date() } });
  if (!(await refreshPages({ ownerId: userId }, true))) throw new Error("The cache still has the page of a deleted account");
  const links = await db().link.findMany({ where: { ownerId: userId }, select: { code: true } });
  if (links.length > 0 && !(await blockCache(links.map((link) => link.code)))) {
    throw new Error("The cache still has links of a deleted account");
  }
}
