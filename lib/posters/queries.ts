import "server-only";
import { io } from "next/cache";
import { db } from "@/lib/db";
import { isLinkId as isUuid } from "@/lib/links/queries";
import { contentSchema, TEMPLATES, type Content, type Template } from "@/lib/posters/content";
import { rangeStart, type Range } from "@/lib/stats/series";

export type Poster = {
  id: string;
  name: string;
  template: Template;
  content: Content;
  logoId: string | null;
  tag: string | null;
  linkId: string;
  code: string;
};
export type PosterScans = Poster & {
  /** Null when the design has no tag of its own, so its scans cannot be told apart. */
  scans: number | null;
};

const visible = (ownerId: string) => ({ ownerId, deletedAt: null, link: { deletedAt: null } });
const fields = {
  id: true, name: true, template: true, content: true, logoId: true, tag: true, linkId: true, link: { select: { code: true } },
} as const;

type Row = Omit<Poster, "template" | "content" | "code"> & { template: string; content: unknown; link: { code: string } };

/** A design that no longer fits the rules is left out instead of breaking the page. */
function toPoster({ link, ...row }: Row): Poster[] {
  const content = contentSchema.safeParse(row.content);
  const template = TEMPLATES.find((name) => name === row.template);
  return content.success && template ? [{ ...row, content: content.data, template, code: link.code }] : [];
}

/** The designs of an owner, of one link or of one campaign, with how often each was scanned in the period. */
export async function listPosters(ownerId: string, range: Range, linkId?: string, campaignId?: string): Promise<PosterScans[]> {
  if (linkId !== undefined && !isUuid(linkId)) return [];
  await io();
  const rows = await db().qrPoster.findMany({
    where: { ...visible(ownerId), ...(linkId ? { linkId } : {}), ...(campaignId ? { link: { deletedAt: null, campaignId } } : {}) },
    orderBy: { createdAt: "desc" },
    select: fields,
  });
  const posters = rows.flatMap(toPoster);
  const tagged = posters.filter(({ tag }) => tag !== null);
  const counts =
    tagged.length === 0
      ? []
      : await db().click.groupBy({
          by: ["linkId", "source"],
          where: {
            linkId: { in: [...new Set(tagged.map((poster) => poster.linkId))] },
            source: { in: [...new Set(tagged.map(({ tag }) => tag!))] },
            trafficType: "HUMAN",
            clickedAt: { gte: rangeStart(new Date(), range) },
          },
          _count: { _all: true },
        });
  const scans = new Map(counts.map((row) => [`${row.linkId} ${row.source}`, row._count._all]));
  return posters.map((poster) => ({
    ...poster,
    scans: poster.tag === null ? null : (scans.get(`${poster.linkId} ${poster.tag}`) ?? 0),
  }));
}

export async function getPoster(ownerId: string, id: string): Promise<Poster | null> {
  if (!isUuid(id)) return null;
  await io();
  const row = await db().qrPoster.findFirst({ where: { ...visible(ownerId), id }, select: fields });
  return row ? (toPoster(row)[0] ?? null) : null;
}
