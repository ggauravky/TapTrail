import "server-only";
import { io } from "next/cache";
import { cache } from "react";
import { db } from "@/lib/db";
import { isLinkId } from "@/lib/links/queries";
import { sourceName } from "@/lib/links/source";
import { readStats } from "@/lib/stats/queries";
import { rangeStart, type Range } from "@/lib/stats/series";

/** The owner is part of the query, so another person's campaign, or a removed one, is not found. */
export const ownCampaign = cache(async (ownerId: string, id: string) => {
  if (!isLinkId(id)) return null;
  await io(); // See lib/db.ts.
  return db().campaign.findFirst({ where: { id, ownerId, removedAt: null }, select: { id: true, name: true, note: true, createdAt: true } });
});
export type Campaign = NonNullable<Awaited<ReturnType<typeof ownCampaign>>>;

export type CampaignChoice = { id: string; name: string };
/** For lists to choose from, in the order of the alphabet. */
export async function campaignChoices(ownerId: string): Promise<CampaignChoice[]> {
  await io();
  const rows = await db().campaign.findMany({ where: { ownerId, removedAt: null }, select: { id: true, name: true } });
  return rows.sort((a, b) => a.name.localeCompare(b.name));
}

export type CampaignRow = Campaign & {
  links: number;
  clicks: number;
  /** Counted per link and day, and added up. */
  visitors: number;
  bots: number;
  /** Where most of its clicks came from. */
  source: string | null;
};

/** Every campaign with its numbers in the period, the one with the most clicks first. */
export async function compareCampaigns(ownerId: string, range: Range): Promise<CampaignRow[]> {
  await io(); // The clock is read per request, never while prerendering.
  const start = rangeStart(new Date(), range);
  const [campaigns, links, totals, sources] = await Promise.all([
    db().campaign.findMany({ where: { ownerId, removedAt: null }, orderBy: { createdAt: "desc" }, select: { id: true, name: true, note: true, createdAt: true } }),
    db().link.groupBy({ by: ["campaignId"], where: { ownerId, deletedAt: null, campaignId: { not: null } }, _count: { _all: true } }),
    db().$queryRaw<{ id: string; clicks: number; visitors: number; bots: number }[]>`
      SELECT l."campaignId"::text AS "id", sum(d."clicks")::int AS "clicks", sum(d."visitors")::int AS "visitors", sum(d."bots")::int AS "bots"
      FROM "Link" l JOIN "DailyStat" d ON d."linkId" = l."id"
      WHERE l."ownerId" = ${ownerId} AND l."deletedAt" IS NULL AND l."campaignId" IS NOT NULL AND d."day" >= ${start}::date
      GROUP BY 1`,
    db().$queryRaw<{ id: string; source: string | null }[]>`
      SELECT DISTINCT ON (l."campaignId") l."campaignId"::text AS "id", c."source"
      FROM "Link" l JOIN "Click" c ON c."linkId" = l."id"
      WHERE l."ownerId" = ${ownerId} AND l."deletedAt" IS NULL AND l."campaignId" IS NOT NULL
        AND c."trafficType" = 'HUMAN' AND c."clickedAt" >= ${start}::timestamptz
      GROUP BY l."campaignId", c."source" ORDER BY l."campaignId", count(*) DESC, c."source"`,
  ]);
  const count = new Map(links.map((row) => [row.campaignId, row._count._all]));
  const total = new Map(totals.map((row) => [row.id, row]));
  const source = new Map(sources.map((row) => [row.id, sourceName(row.source)]));
  return campaigns
    .map((campaign) => {
      const { clicks = 0, visitors = 0, bots = 0 } = total.get(campaign.id) ?? {};
      return { ...campaign, links: count.get(campaign.id) ?? 0, clicks, visitors, bots, source: source.get(campaign.id) ?? null };
    })
    .sort((a, b) => b.clicks - a.clicks);
}

const LINKS = 50;
/** The links of a campaign with the most clicks in the period, and how many there are. */
export async function campaignLinks(ownerId: string, campaignId: string, range: Range) {
  await io();
  const start = rangeStart(new Date(), range);
  return db().$queryRaw<{ id: string; code: string; destination: string; clicks: number; designs: number }[]>`
    SELECT l."id", l."code", l."destination",
      coalesce((SELECT sum(d."clicks") FROM "DailyStat" d WHERE d."linkId" = l."id" AND d."day" >= ${start}::date), 0)::int AS "clicks",
      (SELECT count(*) FROM "QrPoster" p WHERE p."linkId" = l."id" AND p."deletedAt" IS NULL)::int AS "designs"
    FROM "Link" l WHERE l."ownerId" = ${ownerId} AND l."campaignId" = ${campaignId}::uuid AND l."deletedAt" IS NULL
    ORDER BY "clicks" DESC, l."createdAt" DESC LIMIT ${LINKS}`;
}

export const countCampaignLinks = async (ownerId: string, campaignId: string) => {
  await io();
  return db().link.count({ where: { ownerId, campaignId, deletedAt: null } });
};

export const campaignStats = (ownerId: string, campaignId: string, range: Range) =>
  readStats({ link: { ownerId, deletedAt: null, campaignId } }, range);
