import "server-only";
import { io } from "next/cache";
import { db } from "@/lib/db";
import { Prisma } from "@/lib/generated/prisma/client";
import { BIO_SOURCE } from "@/lib/links/source";
import { countryName, deviceNames, readDays, readSources, type Share } from "@/lib/stats/queries";
import { fillDays, rangeStart, type Range } from "@/lib/stats/series";

type Row = { link: string; day: string; country: string | null; device: keyof typeof deviceNames; clicks: number };

/** Adds up the same rows by one of their parts, largest first. */
function shares(rows: Row[], label: (row: Row) => string, most = 6): Share[] {
  const sums = new Map<string, number>();
  for (const row of rows) sums.set(label(row), (sums.get(label(row)) ?? 0) + row.clicks);
  return [...sums].map(([label, clicks]) => ({ label, clicks })).sort((a, b) => b.clicks - a.clicks).slice(0, most);
}

/**
 * Clicks that came from the page itself, since each link was added. Visitors and
 * sources are only known for a whole link, so they are read for one link alone.
 */
export async function bioStats(ownerId: string, range: Range, linkId?: string) {
  await io();
  const start = rangeStart(new Date(), range);
  const page = await db().bioPage.findUnique({
    where: { ownerId },
    select: {
      name: true,
      items: { orderBy: { position: "asc" }, select: { linkId: true, title: true, removedAt: true, link: { select: { code: true, deletedAt: true } } } },
    },
  });
  if (!page) return null;
  const items = page.items.filter(({ link }) => !link.deletedAt);
  const chosen = linkId ? items.find((item) => item.linkId === linkId) : undefined;
  if (linkId && !chosen) return null;
  const ids = (chosen ? [chosen] : items).map((item) => item.linkId);
  const [rows, days, sources] = await Promise.all([
    ids.length === 0
      ? []
      : db().$queryRaw<Row[]>`
        SELECT c."linkId" AS link, to_char(c."clickedAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day, c."country", c."device"::text AS device, count(*)::int AS clicks
        FROM "BioItem" i JOIN "BioPage" p ON p."id" = i."pageId"
        JOIN "Click" c ON c."linkId" = i."linkId" AND c."clickedAt" >= greatest(${start}::timestamptz, i."createdAt")
        WHERE p."ownerId" = ${ownerId} AND i."linkId" IN (${Prisma.join(ids.map((id) => Prisma.sql`${id}::uuid`))})
          AND c."source" = ${BIO_SOURCE} AND c."trafficType" = 'HUMAN'
        GROUP BY 1, 2, 3, 4`,
    chosen ? readDays({ linkId: chosen.linkId }, range) : null,
    chosen ? readSources({ linkId: chosen.linkId }, range) : null,
  ]);
  const byDay = shares(rows, (row) => row.day, range).map(({ label, clicks }) => ({ day: label, clicks, visitors: clicks }));
  const perLink = new Map(shares(rows, (row) => row.link, items.length).map(({ label, clicks }) => [label, clicks]));
  return {
    name: page.name,
    title: chosen?.title ?? null,
    code: chosen?.link.code ?? null,
    clicks: rows.reduce((sum, row) => sum + row.clicks, 0),
    series: fillDays(byDay, start, range),
    /** Cards taken off the page stay listed while they have clicks in this period. */
    cards: items
      .filter((item) => !item.removedAt || perLink.has(item.linkId))
      .map((item) => ({ id: item.linkId, label: item.title + (item.removedAt ? " (not on the page now)" : ""), clicks: perLink.get(item.linkId) ?? 0 }))
      .sort((a, b) => b.clicks - a.clicks),
    countries: shares(rows, (row) => countryName(row.country)),
    devices: shares(rows, (row) => deviceNames[row.device]),
    everywhere: days && sources ? { ...days, sources } : null,
  };
}
