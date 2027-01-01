import "server-only";
import { after } from "next/server";
import { readPage, writePage, type CachedPage } from "@/lib/bio/cache";
import { isNameShape, shapeOf } from "@/lib/bio/names";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { reportError } from "@/lib/errors";
import { BIO_SOURCE } from "@/lib/links/source";
import { note } from "@/lib/security/events";
import { clientNetwork } from "@/lib/security/network";
import { allowed, usedUp } from "@/lib/security/rate-limit";
import { utcDay, visitorHash } from "@/lib/security/visitor";

export type PublicItem = {
  code: string;
  title: string;
  /** Host it leads to. Empty for a link with a password or a limit, which tells nobody its address. */
  host: string | null;
  locked: boolean;
  image: boolean;
  expiresAt: string | null;
  /** Clicks from this page. Empty while the owner keeps them private. */
  clicks: number | null;
};

export type PublicPage = {
  name: string;
  title: string | null;
  about: string | null;
  photo: { id: string; publicId: string } | null;
  items: PublicItem[];
};

type Found = CachedPage | { limited: true };

/** After a failure, visits skip Redis for this long instead of each waiting for it. */
const PAUSE_MS = 30_000;
let pausedUntil = 0;

/** One query for the whole page. Only links that open something are on it. */
async function load(shape: string): Promise<CachedPage> {
  const [row] = await db().$queryRaw<(PublicPage & { open: boolean })[]>`
    SELECT p."name", p."title", p."about",
      (p."publishedAt" IS NOT NULL AND p."blockedAt" IS NULL AND u."blockedAt" IS NULL AND u."deletedAt" IS NULL) AS "open",
      CASE WHEN f."id" IS NULL THEN NULL ELSE json_build_object('id', f."id", 'publicId', f."publicId") END AS "photo",
      coalesce((
        SELECT json_agg(json_build_object(
          'code', l."code", 'title', i."title",
          'host', CASE WHEN l."passwordHash" IS NULL AND l."clickLimit" IS NULL AND m."id" IS NULL THEN l."host" END,
          'locked', l."passwordHash" IS NOT NULL,
          'image', m."id" IS NOT NULL,
          'expiresAt', l."expiresAt",
          'clicks', CASE WHEN p."showCounts" THEN (
            SELECT count(*) FROM "Click" c WHERE c."linkId" = l."id" AND c."clickedAt" >= i."createdAt"
              AND c."source" = ${BIO_SOURCE} AND c."trafficType" = 'HUMAN') END
        ) ORDER BY i."position", i."id")
        FROM "BioItem" i JOIN "Link" l ON l."id" = i."linkId" LEFT JOIN "LinkImage" m ON m."linkId" = l."id"
        WHERE i."pageId" = p."id" AND i."hiddenAt" IS NULL AND i."removedAt" IS NULL AND l."ownerId" = p."ownerId"
          AND l."deletedAt" IS NULL AND l."disabledAt" IS NULL AND l."blockedAt" IS NULL
          AND (l."expiresAt" IS NULL OR l."expiresAt" > now())
          AND (l."clickLimit" IS NULL OR l."totalClicks" < l."clickLimit")
      ), '[]'::json) AS "items"
    FROM "BioName" n JOIN "BioPage" p ON p."id" = n."pageId" JOIN "User" u ON u."id" = p."ownerId"
      LEFT JOIN "BioPhoto" f ON f."id" = p."photoId" AND f."erasedAt" IS NULL
    WHERE n."shape" = ${shape}`;
  if (!row?.open) return { missing: true };
  const { name, title, about, photo, items } = row;
  return shapeOf(name) === shape ? { page: { name, title, about, photo, items } } : { moved: name };
}

/** Redis first, then Postgres, as for short links. Wrong names count as wrong codes do. */
export async function findPage(name: string, headers: Headers): Promise<Found> {
  if (!isNameShape(name)) return { missing: true };
  const shape = shapeOf(name);
  let cacheUp = Date.now() >= pausedUntil;
  const failed = (where: string, error: unknown) => {
    cacheUp = false;
    pausedUntil = Date.now() + PAUSE_MS;
    after(() => reportError(where, error));
  };
  const visitor = () =>
    visitorHash(env().VISITOR_HASH_SECRET, { scope: "miss", day: utcDay(new Date()), ip: clientNetwork(headers), agent: "" });

  let found: CachedPage | null = null;
  try {
    if (cacheUp) found = await readPage(shape);
    if (cacheUp && !found && (await usedUp("miss", visitor()))) {
      note("miss");
      return { limited: true };
    }
  } catch (error) {
    failed("Page cache read", error);
  }
  if (!found) {
    found = await load(shape);
    if (cacheUp) {
      const entry = found;
      await Promise.all([
        writePage(shape, entry),
        "missing" in entry ? allowed("miss", visitor()) : null,
      ]).catch((error: unknown) => failed("Page cache write", error));
    }
  }
  if (!("page" in found)) return found;
  const now = Date.now();
  const items = found.page.items.filter(({ expiresAt }) => !expiresAt || Date.parse(expiresAt) > now);
  return { page: { ...found.page, items } };
}
