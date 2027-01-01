import "server-only";
import { after } from "next/server";
import type { PublicPage } from "@/lib/bio/find";
import { db } from "@/lib/db";
import { reportError } from "@/lib/errors";
import { redis, redisKey } from "@/lib/redis";

/** What a visit needs, under every name the page ever had. */
export type CachedPage = { page: PublicPage } | { moved: string } | { missing: true };

const TTL_SECONDS = 600;
const MISSING_TTL_SECONDS = 60;
/** The number changes with the shape of an entry, so old ones are never misread. */
const key = (shape: string) => redisKey(`bio4:${shape}`);

export const readPage = (shape: string) => redis().get<CachedPage>(key(shape));

/** Only fills an empty place, so a slow visit cannot overwrite a page that was closed meanwhile. */
export async function writePage(shape: string, entry: CachedPage): Promise<void> {
  await redis().set(key(shape), entry, { ex: "missing" in entry ? MISSING_TTL_SECONDS : TTL_SECONDS, nx: true });
}

type Which = { pageId: string } | { ownerId: string } | { codes: string[] };

async function shapesOf(which: Which): Promise<string[]> {
  if ("codes" in which) {
    if (which.codes.length === 0) return [];
    const rows = await db().$queryRaw<{ shape: string }[]>`
      SELECT DISTINCT n."shape" FROM "Link" l
      JOIN "BioItem" i ON i."linkId" = l."id" JOIN "BioName" n ON n."pageId" = i."pageId"
      WHERE l."code" = ANY(${which.codes}::text[])`;
    return rows.map(({ shape }) => shape);
  }
  const rows = await db().bioName.findMany({
    where: "pageId" in which ? { pageId: which.pageId } : { page: { ownerId: which.ownerId } },
    select: { shape: true },
  });
  return rows.map(({ shape }) => shape);
}

async function clear(shapes: string[], closed: boolean): Promise<void> {
  if (!closed) return void (await redis().del(...shapes.map(key)));
  const batch = redis().pipeline();
  for (const shape of shapes) batch.set(key(shape), { missing: true } satisfies CachedPage, { ex: MISSING_TTL_SECONDS });
  await batch.exec();
}

/**
 * Call after the database change. `closed` shuts the page at once. Otherwise it is
 * cleared, and once more a few seconds later, because a visit that read the old page
 * a moment before could still write it back. False when Redis did not answer: the old
 * page may then stay for ten minutes.
 */
export async function refreshPages(which: Which, closed = false): Promise<boolean> {
  try {
    const shapes = await shapesOf(which);
    if (shapes.length === 0) return true;
    if (!closed) {
      after(async () => {
        await new Promise((resolve) => setTimeout(resolve, 3000));
        await clear(shapes, false).catch((error: unknown) => reportError("Second page clear", error));
      });
    }
    await clear(shapes, closed).catch(async () => {
      await new Promise((resolve) => setTimeout(resolve, 500));
      await clear(shapes, closed);
    });
    return true;
  } catch (error) {
    await reportError("Page cache clear", error);
    return false;
  }
}
