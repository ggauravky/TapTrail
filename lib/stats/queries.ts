import "server-only";
import { io } from "next/cache";
import { db } from "@/lib/db";
import { getOwnLink } from "@/lib/links/queries";
import { sourceName } from "@/lib/links/source";
import { regionName } from "@/lib/stats/regions";
import { fillDays, rangeStart, type Range } from "@/lib/stats/series";

export type Share = { label: string; clicks: number; href?: string };
const TOP = 6;

const countryNames = new Intl.DisplayNames(["en"], { type: "region" });
export const countryName = (code: string | null) => (code ? (countryNames.of(code) ?? code) : "Unknown");
/** Clicks from before browsers were saved have none. That is not the same as an unusual one. */
const recorded = (name: string | null) => name ?? "Not recorded";
export const deviceNames = { DESKTOP: "Desktop", MOBILE: "Phone", TABLET: "Tablet", OTHER: "Other" };

/** Whose clicks to read: one link, every link of one owner, or those in one campaign. */
type Scope = { linkId: string } | { link: { ownerId: string; deletedAt: null; campaignId?: string } };

/** The totals of each day, in one small query. */
export async function readDays(scope: Scope, range: Range) {
  await io(); // The clock is read per request, never while prerendering.
  const today = new Date();
  const start = rangeStart(today, range);
  const days = await db().dailyStat.groupBy({
    by: ["day"],
    // Twice the range, so the period before can be compared.
    where: { ...scope, day: { gte: rangeStart(today, range * 2) } },
    _sum: { clicks: true, visitors: true, bots: true, skipped: true },
  });
  const rows = days.map((row) => ({
    day: row.day.toISOString().slice(0, 10),
    clicks: row._sum.clicks ?? 0,
    visitors: row._sum.visitors ?? 0,
    bots: row._sum.bots ?? 0,
    skipped: row._sum.skipped ?? 0,
  }));
  const firstDay = start.toISOString().slice(0, 10);
  const inRange = rows.filter((row) => row.day >= firstDay);
  const total = (part: typeof rows, key: "clicks" | "visitors" | "bots" | "skipped") =>
    part.reduce((sum, day) => sum + day[key], 0);
  const busyDays = inRange.filter((row) => row.visitors > 0).length;
  const series = fillDays(rows, start, range);

  return {
    series,
    clicks: total(inRange, "clicks"),
    /**
     * The average day with clicks. Someone who comes back the next day is a new
     * visitor, so adding the days up would not give a number of people.
     */
    visitorsPerDay: busyDays === 0 ? 0 : total(inRange, "visitors") / busyDays,
    bots: total(inRange, "bots"),
    /** Left out by the limit per network, see recordClick(). */
    skipped: total(inRange, "skipped"),
    clicksBefore: total(rows, "clicks") - total(inRange, "clicks"),
  };
}

/** Where the clicks of one link came from, the largest first. */
export async function readSources(scope: Scope, range: Range): Promise<Share[]> {
  await io();
  const rows = await db().click.groupBy({
    by: ["source"],
    where: { ...scope, trafficType: "HUMAN", clickedAt: { gte: rangeStart(new Date(), range) } },
    _count: { _all: true },
    orderBy: { _count: { id: "desc" } },
    take: TOP,
  });
  return rows.map((row) => ({ label: sourceName(row.source), clicks: row._count._all }));
}

export async function readStats(scope: Scope, range: Range) {
  await io();
  const start = rangeStart(new Date(), range);
  const clicked = { ...scope, trafficType: "HUMAN" as const, clickedAt: { gte: start } };
  const top = { _count: { _all: true as const }, orderBy: { _count: { id: "desc" as const } } };

  const [days, countries, regions, devices, browsers, systems, referrers, sources, automated, perLink] = await Promise.all([
    readDays(scope, range),
    db().click.groupBy({ by: ["country"], where: clicked, ...top, take: TOP }),
    db().click.groupBy({ by: ["country", "region"], where: clicked, ...top, take: TOP }),
    db().click.groupBy({ by: ["device"], where: clicked, ...top }),
    db().click.groupBy({ by: ["browser"], where: clicked, ...top, take: TOP }),
    db().click.groupBy({ by: ["os"], where: clicked, ...top, take: TOP }),
    db().click.groupBy({ by: ["referrerHost"], where: clicked, ...top, take: TOP }),
    db().click.groupBy({ by: ["source"], where: clicked, ...top, take: TOP }),
    db().click.count({ where: { ...clicked, automated: true } }),
    db().dailyStat.groupBy({ by: ["linkId"], where: { ...scope, day: { gte: start }, clicks: { gt: 0 } } }),
  ]);

  return {
    ...days,
    /** Part of clicks, marked by the daily job. */
    automated,
    linksClicked: perLink.length,
    countries: countries.map((row): Share => ({
      label: countryName(row.country),
      clicks: row._count._all,
    })),
    regions: regions.map((row): Share => ({
      label: row.country ? `${regionName(row.country, row.region)}, ${countryName(row.country)}` : "Unknown",
      clicks: row._count._all,
    })),
    devices: devices.map((row): Share => ({
      label: deviceNames[row.device],
      clicks: row._count._all,
    })),
    browsers: browsers.map((row): Share => ({ label: recorded(row.browser), clicks: row._count._all })),
    systems: systems.map((row): Share => ({ label: recorded(row.os), clicks: row._count._all })),
    referrers: referrers.map((row): Share => ({
      label: row.referrerHost ?? "Direct or unknown",
      clicks: row._count._all,
    })),
    sources: sources.map((row): Share => ({
      label: sourceName(row.source),
      clicks: row._count._all,
    })),
  };
}

export type Stats = Awaited<ReturnType<typeof readStats>>;

export async function getStats(ownerId: string, linkId: string, range: Range) {
  const link = await getOwnLink(ownerId, linkId);
  return link ? readStats({ linkId: link.id }, range) : null;
}

export const getAllStats = (ownerId: string, range: Range) =>
  readStats({ link: { ownerId, deletedAt: null } }, range);

export async function getTopLinks(ownerId: string, range: Range): Promise<Share[]> {
  await io();
  const rows = await db().dailyStat.groupBy({
    by: ["linkId"],
    where: { link: { ownerId, deletedAt: null }, day: { gte: rangeStart(new Date(), range) }, clicks: { gt: 0 } },
    _sum: { clicks: true },
    orderBy: { _sum: { clicks: "desc" } },
    take: TOP,
  });
  const links = await db().link.findMany({
    where: { ownerId, id: { in: rows.map((row) => row.linkId) } },
    select: { id: true, code: true },
  });
  const codes = new Map(links.map((link) => [link.id, link.code]));
  return rows.map((row) => ({
    label: codes.get(row.linkId) ?? "Deleted link",
    clicks: row._sum.clicks ?? 0,
    href: `/dashboard/links/${row.linkId}`,
  }));
}
