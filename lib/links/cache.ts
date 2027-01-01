import "server-only";
import { after } from "next/server";
import { refreshPages } from "@/lib/bio/cache";
import { reportError } from "@/lib/errors";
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
/** The number changes with the shape or the key, so old entries are never misread. */
const key = (code: string) => redisKey(`link3:${code.toLowerCase()}`);

export async function readCache(code: string): Promise<CachedLink | null> {
  return redis().get<CachedLink>(key(code));
}

/** Only fills an empty place, so a slow visit cannot overwrite a newer blockCache(). */
export async function writeCache(code: string, link: CachedLink): Promise<void> {
  await redis().set(key(code), link, {
    ex: "missing" in link ? MISSING_TTL_SECONDS : TTL_SECONDS,
    nx: true,
  });
}

/**
 * Call after the database change. A redirect that read the old row just before
 * the change could still write it back, so the key is cleared once more a few
 * seconds later. Returns false when Redis was unreachable; the entry then
 * expires by itself within ten minutes.
 */
export async function clearCache(...codes: string[]): Promise<boolean> {
  after(async () => {
    await new Promise((resolve) => setTimeout(resolve, 3000));
    await removeKeys(codes).catch((error: unknown) => reportError("Second cache clear", error));
  });
  try {
    await removeKeys(codes);
    return true;
  } catch (error) {
    await reportError("Cache clear", error);
    return false;
  }
}

/**
 * For a new random code, which nobody could know or visit before. The answer
 * does not wait for it; the clearing still runs, in case someone guessed the code.
 */
export function clearCacheLater(code: string): void {
  after(() => updateCache([code], false));
}

const BATCH = 500;

async function removeKeys(codes: string[]): Promise<void> {
  for (let from = 0; from < codes.length; from += BATCH) {
    await redis().del(...codes.slice(from, from + BATCH).map(key));
  }
}

/** Redis gets a second chance, because an old entry would keep a closed link alive. */
export async function updateCache(codes: string[], closed: boolean): Promise<boolean> {
  if (codes.length === 0) return true;
  // A bio page shows only links that work, so it is read again too. The link itself has
  // the last word, so a page that could not be cleared opens nothing it should not.
  const pages = refreshPages({ codes });
  const run = () => (closed ? blockCache(codes) : clearCache(...codes));
  const done = await run();
  await pages;
  if (done) return true;
  await new Promise((resolve) => setTimeout(resolve, 500));
  return run();
}

/**
 * Makes links stop working at once. Unlike an empty place, "missing" cannot be
 * filled by a visit that read the old row a moment before. Call it after the
 * database change. Returns false when Redis could not be reached.
 */
export async function blockCache(codes: string[]): Promise<boolean> {
  try {
    for (let from = 0; from < codes.length; from += BATCH) {
      const batch = redis().pipeline();
      for (const code of codes.slice(from, from + BATCH)) {
        batch.set(key(code), { missing: true } satisfies CachedLink, { ex: MISSING_TTL_SECONDS });
      }
      await batch.exec();
    }
    return true;
  } catch (error) {
    await reportError("Cache block", error);
    return false;
  }
}
