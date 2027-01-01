import "server-only";
import { after } from "next/server";
import { readPage, writePage, type CachedPage } from "@/lib/bio/cache";
import { faceWith, isShown, type LinkFacts } from "@/lib/bio/cards";
import { hasLink, inTime, pictureIds, reconcile, withPictures, type Backdrop, type Cover, type Design, type Theme } from "@/lib/bio/design";
import { readDesign } from "@/lib/bio/design-schema";
import { isNameShape, shapeOf } from "@/lib/bio/names";
import { firstTheme } from "@/lib/bio/templates";
import type { ViewCard } from "@/lib/bio/view";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { reportError } from "@/lib/errors";
import { BIO_SOURCE } from "@/lib/links/source";
import { note } from "@/lib/security/events";
import { clientNetwork } from "@/lib/security/network";
import { allowed, usedUp } from "@/lib/security/rate-limit";
import { utcDay, visitorHash } from "@/lib/security/visitor";

/** As in ViewCard, but `image` is the id of a picture. The dates are checked at every visit. */
export type PublicCard = ViewCard & { from: string | null; until: string | null };

export type PublicPage = {
  name: string;
  /** Never sent to visitors. Tells the owner's own visit apart. */
  ownerId: string;
  title: string | null;
  about: string | null;
  photo: string | null;
  cover: Cover | null;
  backdrop: Backdrop | null;
  theme: Theme;
  cards: PublicCard[];
  /** Files of the pictures on the page, by id. */
  files: Record<string, string>;
};

type Found = CachedPage | { limited: true };

/** After a failure, visits skip Redis for this long instead of each waiting for it. */
const PAUSE_MS = 30_000;
let pausedUntil = 0;

/** A page without a design, from before there were any. */
export const plainDesign = (): Design => ({ v: 1, title: "", about: "", photo: null, cover: null, backdrop: null, highlight: null, showCounts: false, theme: firstTheme, cards: [] });

type LinkRow = LinkFacts & { linkId: string; title: string; hidden: boolean; expiresAt: string | null };
type PageRow = {
  name: string;
  ownerId: string;
  title: string | null;
  about: string | null;
  photoId: string | null;
  showCounts: boolean;
  version: number;
  open: boolean;
  live: unknown;
  liveVersion: number | null;
  links: LinkRow[];
  files: Record<string, string>;
};

/** Cards as visitors get them. */
function toCards(design: Design, links: LinkRow[], files: Record<string, string>): PublicCard[] {
  const byId = new Map(links.map((link) => [link.linkId, link]));
  return withPictures(design, new Set(Object.keys(files))).cards.flatMap((card) => {
    if (!isShown(card, hasLink(card) ? byId.get(card.linkId) : undefined)) return [];
    return [{ ...faceWith(card, (linkId) => byId.get(linkId)), from: card.from, until: card.until, lit: card.id === design.highlight }];
  });
}

/** One query for the whole page. */
async function load(shape: string): Promise<CachedPage> {
  const [row] = await db().$queryRaw<PageRow[]>`
    SELECT p."name", p."ownerId", p."title", p."about", p."photoId", p."showCounts", p."version", d."live", d."liveVersion",
      (p."publishedAt" IS NOT NULL AND p."blockedAt" IS NULL AND u."blockedAt" IS NULL AND u."deletedAt" IS NULL) AS "open",
      coalesce((SELECT json_object_agg(f."id", f."publicId") FROM "BioPhoto" f WHERE f."pageId" = p."id" AND f."erasedAt" IS NULL), '{}'::json) AS "files",
      coalesce((
        SELECT json_agg(json_build_object(
          'linkId', l."id", 'code', l."code", 'title', i."title", 'hidden', i."hiddenAt" IS NOT NULL,
          'open', l."disabledAt" IS NULL AND l."blockedAt" IS NULL AND (l."expiresAt" IS NULL OR l."expiresAt" > now())
            AND (l."clickLimit" IS NULL OR l."totalClicks" < l."clickLimit"),
          'host', CASE WHEN l."passwordHash" IS NULL AND l."clickLimit" IS NULL AND m."id" IS NULL THEN l."host" END,
          'locked', l."passwordHash" IS NOT NULL,
          'image', m."id" IS NOT NULL,
          'expiresAt', l."expiresAt",
          'clicks', CASE WHEN p."showCounts" THEN (
            SELECT count(*) FROM "Click" c WHERE c."linkId" = l."id" AND c."clickedAt" >= i."createdAt"
              AND c."source" = ${BIO_SOURCE} AND c."trafficType" = 'HUMAN') END
        ) ORDER BY i."position", i."id")
        FROM "BioItem" i JOIN "Link" l ON l."id" = i."linkId" LEFT JOIN "LinkImage" m ON m."linkId" = l."id"
        WHERE i."pageId" = p."id" AND i."removedAt" IS NULL AND l."ownerId" = p."ownerId" AND l."deletedAt" IS NULL
      ), '[]'::json) AS "links"
    FROM "BioName" n JOIN "BioPage" p ON p."id" = n."pageId" JOIN "User" u ON u."id" = p."ownerId"
      LEFT JOIN "BioDesign" d ON d."pageId" = p."id"
    WHERE n."shape" = ${shape}`;
  if (!row?.open) return { missing: true };
  const { name, ownerId, links } = row;
  if (shapeOf(name) !== shape) return { moved: name };
  const stored = row.live === null ? null : readDesign(row.live);
  const plain = { title: row.title ?? "", about: row.about ?? "", photo: row.photoId, showCounts: row.showCounts };
  const design = stored && row.liveVersion === row.version ? stored : reconcile(stored ?? plainDesign(), plain, links);
  // Only the files that are on the page. The others are old, and nobody may open them.
  const files = Object.fromEntries(pictureIds(design).flatMap((id) => (row.files[id] ? [[id, row.files[id]]] : [])));
  const page: PublicPage = {
    name,
    ownerId,
    title: row.title,
    about: row.about,
    photo: design.photo && files[design.photo] ? design.photo : null,
    cover: design.cover && files[design.cover.image] ? design.cover : null,
    backdrop: design.backdrop && files[design.backdrop.image] ? design.backdrop : null,
    theme: design.theme,
    cards: toCards(design, links, files),
    files,
  };
  return { page };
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
  const over = ({ expiresAt }: ViewCard) => Boolean(expiresAt) && Date.parse(expiresAt!) <= now;
  const cards = found.page.cards.flatMap((card) => {
    if (!inTime(card, now)) return [];
    if (card.pictures) return [{ ...card, pictures: card.pictures.map((one) => (over(one) ? { ...one, code: null } : one)) }];
    return !over(card) ? [card] : card.kind === "image" ? [{ ...card, code: null }] : [];
  });
  return { page: { ...found.page, cards } };
}
