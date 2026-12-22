import "server-only";
import { db } from "@/lib/db";
import { getOwnLink } from "@/lib/links/queries";
import { fillDays, rangeStart, type Range } from "@/lib/stats/series";

export type Share = { label: string; clicks: number };
const TOP = 6;

const countryNames = new Intl.DisplayNames(["en"], { type: "region" });
const deviceNames = { DESKTOP: "Desktop", MOBILE: "Phone", TABLET: "Tablet", OTHER: "Other" };

export async function getStats(ownerId: string, linkId: string, range: Range) {
  const link = await getOwnLink(ownerId, linkId);
  if (!link) return null;

  const start = rangeStart(new Date(), range);
  const where = {
    linkId: link.id,
    trafficType: "HUMAN" as const,
    clickedAt: { gte: start },
  };
  const top = { _count: { _all: true as const }, orderBy: { _count: { id: "desc" as const } } };

  const [days, countries, devices, referrers] = await Promise.all([
    db().dailyStat.findMany({
      where: { linkId: link.id, day: { gte: start } },
      select: { day: true, clicks: true, visitors: true },
    }),
    db().click.groupBy({ by: ["country"], where, ...top, take: TOP }),
    db().click.groupBy({ by: ["device"], where, ...top }),
    db().click.groupBy({ by: ["referrerHost"], where, ...top, take: TOP }),
  ]);

  const series = fillDays(
    days.map((row) => ({ ...row, day: row.day.toISOString().slice(0, 10) })),
    start,
    range,
  );
  return {
    series,
    clicks: series.reduce((sum, day) => sum + day.clicks, 0),
    visitors: series.reduce((sum, day) => sum + day.visitors, 0),
    countries: countries.map((row): Share => ({
      label: row.country ? (countryNames.of(row.country) ?? row.country) : "Unknown",
      clicks: row._count._all,
    })),
    devices: devices.map((row): Share => ({
      label: deviceNames[row.device],
      clicks: row._count._all,
    })),
    referrers: referrers.map((row): Share => ({
      label: row.referrerHost ?? "Direct or unknown",
      clicks: row._count._all,
    })),
  };
}
