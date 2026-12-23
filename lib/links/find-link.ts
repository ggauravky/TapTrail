import "server-only";
import { after } from "next/server";
import { db } from "@/lib/db";
import { reportError } from "@/lib/errors";
import { readCache, writeCache, type CachedLink } from "@/lib/links/cache";
import { allowed } from "@/lib/security/rate-limit";

type Found = CachedLink | { limited: true };

/** Redis first, then Postgres. Redis being down only makes this slower. */
export async function findLink(code: string, visitorKey: () => string): Promise<Found> {
  let cacheUp = true;
  try {
    const cached = await readCache(code);
    if (cached) return cached;
  } catch (error) {
    cacheUp = false;
    after(() => reportError("Link cache read", error));
  }

  if (cacheUp && !(await allowed("miss", visitorKey()).catch(() => true))) {
    return { limited: true };
  }

  const row = await db().link.findUnique({
    where: { code },
    select: {
      id: true,
      destination: true,
      disabledAt: true,
      blockedAt: true,
      owner: { select: { blockedAt: true } },
      expiresAt: true,
      clickLimit: true,
      passwordHash: true,
    },
  });
  let link: CachedLink;
  if (!row || row.disabledAt || row.blockedAt || row.owner.blockedAt) link = { missing: true };
  else if (row.passwordHash !== null || row.clickLimit !== null) link = { id: row.id, guarded: true };
  else {
    link = { id: row.id, url: row.destination, expiresAt: row.expiresAt?.toISOString() ?? null };
  }

  if (cacheUp) await writeCache(code, link).catch((error: unknown) => reportError("Link cache write", error));
  return link;
}
