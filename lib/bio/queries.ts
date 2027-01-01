import "server-only";
import { io } from "next/cache";
import type { LinkItem } from "@/components/link-actions";
import { hasLink, pictureIds, reconcile, type Design } from "@/lib/bio/design";
import { readDesign } from "@/lib/bio/design-schema";
import { plainDesign } from "@/lib/bio/find";
import { db } from "@/lib/db";
import { toItem } from "@/lib/links/queries";
import { BIO_SOURCE } from "@/lib/links/source";

/** A link on the page, or one that could be put there. */
export type Choice = Pick<LinkItem, "id" | "code" | "destination" | "image" | "state" | "locked" | "clickLimit">;
/** With its clicks from this page. */
export type EditorLink = Choice & { clicks: number };

export type EditorPage = {
  name: string;
  published: boolean;
  /** Disabled by TapTrail. */
  blocked: boolean;
  design: Design;
  /** Of the saved draft. Zero while there is none. */
  version: number;
  /** The draft differs from what visitors see. */
  changed: boolean;
  /** Nothing on it yet, so the guided start opens. */
  fresh: boolean;
  /** Every link that has a card, by id. One that is missing was deleted. */
  links: Record<string, EditorLink>;
};

export const toChoice = ({ id, code, destination, image, state, locked, clickLimit }: LinkItem): Choice => ({
  id, code, destination, image, state, locked, clickLimit,
});

const linkFields = {
  id: true, code: true, destination: true, expiresAt: true, clickLimit: true, totalClicks: true, passwordHash: true,
  tags: true, createdAt: true, disabledAt: true, blockedAt: true,
  owner: { select: { blockedAt: true, deletedAt: true } },
  image: { select: { id: true, title: true } },
} as const;

/** Written the same way, because both went through the same schema. */
export const sameDesign = (a: Design, b: Design) => JSON.stringify(a) === JSON.stringify(b);

type Stored = {
  title: string | null; about: string | null; photoId: string | null; showCounts: boolean; version: number;
  items: { linkId: string; title: string; hiddenAt: Date | null }[];
  design: { draft: unknown; draftVersion: number; live: unknown; liveVersion: number | null } | null;
};
/** What a page needs for currentDesigns(). */
export const designFields = {
  title: true, about: true, photoId: true, showCounts: true, version: true,
  items: {
    where: { removedAt: null, link: { deletedAt: null } },
    orderBy: [{ position: "asc" as const }, { id: "asc" as const }],
    select: { linkId: true, title: true, hiddenAt: true },
  },
  design: { select: { draft: true, draftVersion: true, live: true, liveVersion: true } },
};

/** The draft and the public design of a page, also for one that an older version of the app saved last. */
export function currentDesigns(page: Stored): { draft: Design; live: Design } {
  const plain = { title: page.title ?? "", about: page.about ?? "", photo: page.photoId, showCounts: page.showCounts };
  const items = page.items.map(({ linkId, title, hiddenAt }) => ({ linkId, title, hidden: hiddenAt !== null }));
  const live = readDesign(page.design?.live);
  const draft = readDesign(page.design?.draft);
  if (live && page.design?.liveVersion === page.version) return { draft: draft ?? live, live };
  const now = reconcile(live ?? plainDesign(), plain, items);
  return { draft: draft ? reconcile(draft, plain, items) : now, live: now };
}

/** The own links among these, as the editor shows them. */
export async function editorLinks(ownerId: string, ids: string[]): Promise<Record<string, EditorLink>> {
  if (ids.length === 0) return {};
  const [links, rows] = await Promise.all([
    db().link.findMany({ where: { id: { in: ids }, ownerId, deletedAt: null }, select: linkFields }),
    db().$queryRaw<{ id: string; clicks: number }[]>`
      SELECT i."linkId" AS "id", count(*)::int AS "clicks" FROM "BioItem" i JOIN "BioPage" p ON p."id" = i."pageId" JOIN "Click" c ON c."linkId" = i."linkId"
      WHERE p."ownerId" = ${ownerId} AND i."linkId" = ANY(${ids}::uuid[]) AND c."clickedAt" >= i."createdAt"
        AND c."source" = ${BIO_SOURCE} AND c."trafficType" = 'HUMAN' GROUP BY i."linkId"`,
  ]);
  const clicks = new Map(rows.map((row) => [row.id, row.clicks]));
  const now = new Date();
  return Object.fromEntries(links.map((link) => [link.id, { ...toChoice(toItem({ ...link, check: null, campaign: null }, now)), clicks: clicks.get(link.id) ?? 0 }]));
}

/** The page as its owner edits it, also while it is offline. */
export async function getEditorPage(ownerId: string): Promise<EditorPage | null> {
  await io(); // See lib/db.ts.
  const page = await db().bioPage.findUnique({
    where: { ownerId },
    select: { ...designFields, name: true, publishedAt: true, blockedAt: true, photos: { where: { erasedAt: null }, select: { id: true } } },
  });
  if (!page) return null;
  const { draft, live } = currentDesigns(page);
  const kept = new Set(page.photos.map(({ id }) => id));
  return {
    name: page.name,
    published: page.publishedAt !== null,
    blocked: page.blockedAt !== null,
    design: withPictures(draft, kept),
    version: page.design?.draftVersion ?? 0,
    changed: !sameDesign(draft, live),
    fresh: page.publishedAt === null && !page.design && page.items.length === 0,
    links: await editorLinks(ownerId, [...new Set(draft.cards.filter(hasLink).map((card) => card.linkId))]),
  };
}

/** Takes out pictures that an admin erased, or that never belonged to the page. */
export function withPictures(design: Design, kept: Set<string>): Design {
  if (pictureIds(design).every((id) => kept.has(id))) return design;
  const own = (id: string | null) => (id && kept.has(id) ? id : null);
  return { ...design, photo: own(design.photo), cover: design.cover && own(design.cover.image) ? design.cover : null, cards: design.cards.map((card) => ("image" in card ? { ...card, image: own(card.image) } : card)) };
}
