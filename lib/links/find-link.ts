import "server-only";
import { after } from "next/server";
import { db } from "@/lib/db";
import { reportError } from "@/lib/errors";
import { readCache, writeCache, type CachedLink } from "@/lib/links/cache";
import { note } from "@/lib/security/events";
import { allowed, usedUp } from "@/lib/security/rate-limit";

type Found = CachedLink | { limited: true };

/** After a failure, visits skip Redis for this long instead of each waiting for it. */
const PAUSE_MS = 30_000;
let pausedUntil = 0;

/**
 * Redis first, then Postgres. When Redis is down or its free limit is used up,
 * links keep working, only a little slower.
 */
export async function findLink(code: string, visitorKey: () => string): Promise<Found> {
  let cacheUp = Date.now() >= pausedUntil;
  const cacheFailed = (where: string, error: unknown) => {
    cacheUp = false;
    pausedUntil = Date.now() + PAUSE_MS;
    after(() => reportError(where, error));
  };

  if (cacheUp) {
    try {
      const cached = await readCache(code);
      if (cached) return cached;
    } catch (error) {
      cacheFailed("Link cache read", error);
    }
  }
  if (cacheUp) {
    try {
      if (await usedUp("miss", visitorKey())) {
        note("miss");
        return { limited: true };
      }
    } catch (error) {
      cacheFailed("Lookup limit", error);
    }
  }

  // Finds a name in any capitals through the index on lower("code").
  const [row] = await db().$queryRaw<
    { id: string; destination: string; expiresAt: Date | null; off: boolean; guarded: boolean }[]
  >`
    SELECT l."id", l."destination", l."expiresAt",
      (l."deletedAt" IS NOT NULL OR l."disabledAt" IS NOT NULL OR l."blockedAt" IS NOT NULL
        OR u."blockedAt" IS NOT NULL OR u."deletedAt" IS NOT NULL) AS "off",
      (l."passwordHash" IS NOT NULL OR l."clickLimit" IS NOT NULL) AS "guarded"
    FROM "Link" l JOIN "User" u ON u."id" = l."ownerId"
    WHERE lower(l."code") = ${code.toLowerCase()}`;
  let link: CachedLink;
  if (!row || row.off) link = { missing: true };
  else if (row.guarded) link = { id: row.id, guarded: true };
  else link = { id: row.id, url: row.destination, expiresAt: row.expiresAt?.toISOString() ?? null };

  // Only wrong guesses count. Many people on one network may open a real link at
  // once, before the first of them has put it in the cache.
  if (cacheUp && "missing" in link) {
    await allowed("miss", visitorKey()).catch((error: unknown) => cacheFailed("Lookup limit", error));
  }
  if (cacheUp) await writeCache(code, link).catch((error: unknown) => cacheFailed("Link cache write", error));
  return link;
}
