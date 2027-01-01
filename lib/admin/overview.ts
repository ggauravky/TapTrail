import "server-only";
import { io } from "next/cache";
import { db } from "@/lib/db";
import { reportError } from "@/lib/errors";
import { redis, redisKey } from "@/lib/redis";
import { fillDays, rangeStart, type Range } from "@/lib/stats/series";

const TTL_SECONDS = 60;
const DAY = 86_400_000;
const TOP = 8;

type LinkCounts = {
  total: number;
  new7: number;
  new30: number;
  deleted: number;
  on: number;
  off: number;
  blocked: number;
  expired: number;
  full: number;
  clicks: number;
};

/** Everyone who can sign in. Null when the count fails, never a guess. */
async function accounts(now: Date) {
  try {
    const since = (days: number) =>
      db().authUser.count({ where: { createdAt: { gt: new Date(now.getTime() - days * DAY) } } });
    const [total, new7, new30] = await Promise.all([db().authUser.count(), since(7), since(30)]);
    return { total, new7, new30 };
  } catch (error) {
    await reportError("Account count", error);
    return null;
  }
}

async function readOverview(range: Range) {
  const now = new Date();
  const start = rangeStart(now, range);
  const week = new Date(now.getTime() - 7 * DAY);
  const month = new Date(now.getTime() - 30 * DAY);

  const [people, [links], [active], days, domains, blockedUsers] = await Promise.all([
    accounts(now),
    // One pass over the links. The states are decided in the order of linkState().
    db().$queryRaw<LinkCounts[]>`
      SELECT count(*)::int AS "total",
        count(*) FILTER (WHERE "createdAt" >= ${week}::timestamptz)::int AS "new7",
        count(*) FILTER (WHERE "createdAt" >= ${month}::timestamptz)::int AS "new30",
        count(*) FILTER (WHERE "state" = 'deleted')::int AS "deleted",
        count(*) FILTER (WHERE "state" = 'on')::int AS "on",
        count(*) FILTER (WHERE "state" = 'off')::int AS "off",
        count(*) FILTER (WHERE "state" = 'blocked')::int AS "blocked",
        count(*) FILTER (WHERE "state" = 'expired')::int AS "expired",
        count(*) FILTER (WHERE "state" = 'full')::int AS "full",
        coalesce(sum("totalClicks"), 0)::float8 AS "clicks"
      FROM (
        SELECT l."createdAt", l."totalClicks", CASE
          WHEN l."deletedAt" IS NOT NULL THEN 'deleted'
          WHEN l."blockedAt" IS NOT NULL OR u."blockedAt" IS NOT NULL THEN 'blocked'
          WHEN l."disabledAt" IS NOT NULL OR u."deletedAt" IS NOT NULL THEN 'off'
          WHEN l."expiresAt" <= ${now}::timestamptz THEN 'expired'
          WHEN l."totalClicks" >= l."clickLimit" THEN 'full'
          ELSE 'on' END AS "state"
        FROM "Link" l JOIN "User" u ON u."id" = l."ownerId"
      ) links`,
    // Opening a link page was not recorded before the admin panel, making a link was.
    db().$queryRaw<{ week: number; month: number }[]>`
      SELECT count(*) FILTER (WHERE "at" >= ${week}::timestamptz)::int AS "week", count(*)::int AS "month"
      FROM (
        SELECT "id", max("at") AS "at" FROM (
          SELECT "id", "lastActiveAt" AS "at" FROM "User" WHERE "lastActiveAt" >= ${month}::timestamptz
          UNION ALL
          SELECT u."id", (SELECT max(l."createdAt") FROM "Link" l WHERE l."ownerId" = u."id") FROM "User" u
          WHERE NOT EXISTS (SELECT 1 FROM "Team" t WHERE t."id" = u."id")
        ) seen GROUP BY "id"
      ) people WHERE "at" >= ${month}::timestamptz`,
    db().dailyStat.groupBy({
      by: ["day"],
      where: { day: { gte: rangeStart(now, range * 2) } },
      _sum: { clicks: true, visitors: true, bots: true, skipped: true },
    }),
    db().link.groupBy({
      by: ["host"],
      where: { host: { not: null } },
      _count: { _all: true },
      _sum: { totalClicks: true },
      orderBy: { _sum: { totalClicks: "desc" } },
      take: TOP,
    }),
    db().user.count({ where: { blockedAt: { not: null }, team: null } }),
  ]);

  const rows = days.map((row) => ({
    day: row.day.toISOString().slice(0, 10),
    clicks: row._sum.clicks ?? 0,
    visitors: row._sum.visitors ?? 0,
    bots: row._sum.bots ?? 0,
    skipped: row._sum.skipped ?? 0,
  }));
  const firstDay = start.toISOString().slice(0, 10);
  const today = rows.find((row) => row.day === now.toISOString().slice(0, 10));
  const inRange = rows.filter((row) => row.day >= firstDay);
  const sum = (part: typeof rows, key: "clicks" | "bots" | "skipped") => part.reduce((total, row) => total + row[key], 0);

  return {
    at: now.toISOString(),
    people,
    active,
    blockedUsers,
    links,
    today: { clicks: today?.clicks ?? 0, bots: today?.bots ?? 0 },
    clicks: sum(inRange, "clicks"),
    clicksBefore: sum(rows.filter((row) => row.day < firstDay), "clicks"),
    bots: sum(inRange, "bots"),
    skipped: sum(inRange, "skipped"),
    series: fillDays(
      inRange.map(({ day, clicks, visitors }) => ({ day, clicks, visitors })),
      start,
      range,
    ),
    domains: domains.map((row) => ({
      host: row.host ?? "",
      links: row._count._all,
      clicks: row._sum.totalClicks ?? 0,
    })),
  };
}

export type Overview = Awaited<ReturnType<typeof readOverview>>;

/** Kept for a minute, so opening the page often costs the database nothing. */
export async function getOverview(range: Range): Promise<Overview> {
  await io(); // The clock is read per request, never while prerendering.
  const key = redisKey(`admin:overview2:${range}`);
  const cached = await redis().get<Overview>(key).catch(() => null);
  if (cached) return cached;
  const fresh = await readOverview(range);
  await redis().set(key, fresh, { ex: TTL_SECONDS }).catch(() => null);
  return fresh;
}

export async function countOpenReports() {
  await io();
  const [links, pages] = await Promise.all([
    db().report.count({ where: { closedAt: null } }),
    db().pageReport.count({ where: { closedAt: null } }),
  ]);
  return links + pages;
}
