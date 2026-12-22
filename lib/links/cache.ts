import "server-only";
import { after } from "next/server";
import { redis, redisKey } from "@/lib/redis";

/**
 * "Guarded" links have a password or a click limit. Their destination is not
 * cached, so every visit is checked in the database.
 */
export type CachedLink =
  | { id: string; url: string; expiresAt: string | null }
  | { id: string; guarded: true }
  | { missing: true };

const TTL_SECONDS = 600;
const MISSING_TTL_SECONDS = 60;
/** The number changes with the shape above, so old entries are never misread. */
const key = (code: string) => redisKey(`link2:${code}`);

export async function readCache(code: string): Promise<CachedLink | null> {
  return redis().get<CachedLink>(key(code));
}

export async function writeCache(code: string, link: CachedLink): Promise<void> {
  await redis().set(key(code), link, {
    ex: "missing" in link ? MISSING_TTL_SECONDS : TTL_SECONDS,
  });
}

/**
 * Call after the database change. A redirect that read the old row just before
 * the change could still write it back, so the key is cleared once more a few
 * seconds later. Returns false when Redis was unreachable; the entry then
 * expires by itself within ten minutes.
 */
export async function clearCache(code: string): Promise<boolean> {
  after(async () => {
    await new Promise((resolve) => setTimeout(resolve, 3000));
    await redis()
      .del(key(code))
      .catch(() => console.error("Second cache clear failed"));
  });
  try {
    await redis().del(key(code));
    return true;
  } catch {
    console.error("Cache clear failed");
    return false;
  }
}
