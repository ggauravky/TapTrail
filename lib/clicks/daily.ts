import "server-only";
import { db } from "@/lib/db";
import { CLICK_BURST } from "@/lib/security/rate-limit";

const DAY = 86_400_000;
/** Today and the five days before. Read once more each night, so a missed run is made up for. */
const KEEP_DAYS = 6;
/** This many pauses in a row, all nearly the same length. */
const PAUSES = 20;
/**
 * How much the pauses may differ: their standard deviation as a share of their
 * average. People who arrive on their own give about 1, also when hundreds share
 * one address. Twenty such pauses below 0.2 practically never happen by chance.
 */
const EVEN = 0.2;

/** The finished days that still have network codes: up to midnight UTC, today left out. */
export function finishedDays(now: Date): { from: Date; until: Date } {
  const until = new Date(Math.floor(now.getTime() / DAY) * DAY);
  return { from: new Date(until.getTime() - (KEEP_DAYS - 1) * DAY), until };
}

/**
 * Marks clicks that arrived like clockwork: one network and browser opening one
 * link with even pauses. Being busy is never enough, because a campus or a mobile
 * network shares one address. Nothing is taken out of the counts.
 *
 * Past CLICK_BURST the limit per network keeps about one click a second, which
 * makes any crowd look even. There, only pauses the limit cannot cause count.
 */
export async function markAutomated(now: Date): Promise<number> {
  const { from, until } = finishedDays(now);
  return db().$executeRaw`
    WITH clicks AS (
      SELECT "id", "linkId", "networkHash", "device", "browser", "os", "clickedAt",
        row_number() OVER (PARTITION BY "linkId", "networkHash" ORDER BY "clickedAt", "id") AS "place",
        extract(epoch FROM "clickedAt" - lag("clickedAt") OVER same)::float8 AS "pause"
      FROM "Click"
      WHERE "networkHash" IS NOT NULL AND "trafficType" = 'HUMAN'
        AND "clickedAt" >= ${from}::timestamptz AND "clickedAt" < ${until}::timestamptz
      WINDOW same AS (PARTITION BY "linkId", "networkHash", "device", "browser", "os" ORDER BY "clickedAt", "id")
    ), runs AS (
      SELECT *,
        count("pause") OVER run = ${PAUSES}::int
          AND avg("pause") OVER run > 0
          AND stddev_samp("pause") OVER run < ${EVEN}::float8 * avg("pause") OVER run
          AND ("place" <= ${CLICK_BURST}::int OR avg("pause") OVER run > 3) AS "even"
      FROM clicks
      WINDOW run AS (
        PARTITION BY "linkId", "networkHash", "device", "browser", "os" ORDER BY "clickedAt", "id"
        ROWS BETWEEN ${PAUSES - 1}::int PRECEDING AND CURRENT ROW
      )
    ), marked AS (
      SELECT "id", bool_or("even") OVER (
        PARTITION BY "linkId", "networkHash", "device", "browser", "os" ORDER BY "clickedAt", "id"
        ROWS BETWEEN CURRENT ROW AND ${PAUSES}::int FOLLOWING
      ) AS "automated"
      FROM runs
    )
    UPDATE "Click" SET "automated" = true
    FROM marked
    WHERE "Click"."id" = marked."id" AND marked."automated" AND NOT "Click"."automated"`;
}

/** Empties network codes before they are 7 days old. The clicks themselves stay. */
export async function forgetNetworks(now: Date): Promise<number> {
  return db().$executeRaw`
    UPDATE "Click" SET "networkHash" = NULL
    WHERE "networkHash" IS NOT NULL AND "clickedAt" < ${finishedDays(now).from}::timestamptz`;
}

export type Mismatch = { linkId: string; day: string | null; what: string; counted: number; stored: number };

/**
 * Compares every place that holds a count, and changes nothing. One statement
 * sees one moment, and a click is saved in all places at once, so a click that
 * arrives meanwhile cannot look like a mistake. Rows are compared for the last
 * finished days only: older details may be gone one day without a mistake.
 */
export async function findMismatches(now: Date): Promise<Mismatch[]> {
  const { from, until } = finishedDays(now);
  return db().$queryRaw<Mismatch[]>`
    WITH clicks AS (
      SELECT "linkId", ("clickedAt" AT TIME ZONE 'UTC')::date AS "day",
        count(*) FILTER (WHERE "trafficType" = 'HUMAN')::int AS "clicks",
        count(*) FILTER (WHERE "trafficType" <> 'HUMAN')::int AS "bots"
      FROM "Click"
      WHERE "clickedAt" >= ${from}::timestamptz AND "clickedAt" < ${until}::timestamptz
      GROUP BY 1, 2
    ), people AS (
      SELECT "linkId", "day", count(*)::int AS "visitors" FROM "DailyVisitor"
      WHERE "day" >= (${from}::timestamptz AT TIME ZONE 'UTC')::date AND "day" < (${until}::timestamptz AT TIME ZONE 'UTC')::date
      GROUP BY 1, 2
    ), stats AS (
      SELECT "linkId", "day", "clicks", "bots", "visitors" FROM "DailyStat"
      WHERE "day" >= (${from}::timestamptz AT TIME ZONE 'UTC')::date AND "day" < (${until}::timestamptz AT TIME ZONE 'UTC')::date
    ), days AS (
      SELECT "linkId", "day", pair.*
      FROM clicks FULL JOIN people USING ("linkId", "day") FULL JOIN stats USING ("linkId", "day")
      CROSS JOIN LATERAL (VALUES
        ('clicks', coalesce(clicks."clicks", 0), coalesce(stats."clicks", 0)),
        ('bots', coalesce(clicks."bots", 0), coalesce(stats."bots", 0)),
        ('visitors', coalesce(people."visitors", 0), coalesce(stats."visitors", 0))
      ) AS pair ("what", "counted", "stored")
    ), totals AS (
      SELECT "Link"."id", coalesce(sum("DailyStat"."clicks"), 0)::int AS "counted", "Link"."totalClicks"
      FROM "Link" LEFT JOIN "DailyStat" ON "DailyStat"."linkId" = "Link"."id"
      GROUP BY "Link"."id"
    )
    SELECT "linkId"::text, to_char("day", 'YYYY-MM-DD') AS "day", "what", "counted", "stored"
    FROM days WHERE "counted" <> "stored"
    UNION ALL
    SELECT "id"::text, NULL, 'total', "counted", "totalClicks" FROM totals WHERE "counted" <> "totalClicks"
    ORDER BY 2, 1, 3`;
}
