import "server-only";
import type { Device, TrafficType } from "@/lib/clicks/classify";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { allowed } from "@/lib/security/rate-limit";
import { utcDay, visitorHash } from "@/lib/security/visitor";

export type ClickInput = {
  linkId: string;
  at: Date;
  traffic: TrafficType;
  device: Device;
  country: string | null;
  referrerHost: string | null;
  source: string | null;
  ip: string;
  agent: string;
};

/**
 * Counts one visit and returns where it leads, or null when the link is off,
 * expired or used up. The rules are checked by the same UPDATE that adds the
 * click: parallel visits wait for each other on the row, so a limit of 100 lets
 * exactly 100 through. Everything is one statement, saved together or not at all.
 */
export async function claimClick(click: ClickInput): Promise<string | null> {
  const { linkId, at, device, country, referrerHost, source } = click;
  const day = utcDay(at);
  const hash = visitorHash(env().VISITOR_HASH_SECRET, {
    scope: linkId,
    day,
    ip: click.ip,
    agent: click.agent,
  });
  const rows = await db().$queryRaw<{ destination: string }[]>`
    WITH claim AS (
      UPDATE "Link" SET "totalClicks" = "totalClicks" + 1
      WHERE "id" = ${linkId}::uuid
        AND "disabledAt" IS NULL
        AND "blockedAt" IS NULL
        AND NOT EXISTS (
          SELECT 1 FROM "User" WHERE "User"."id" = "Link"."ownerId" AND ("User"."blockedAt" IS NOT NULL OR "User"."deletedAt" IS NOT NULL)
        )
        AND ("expiresAt" IS NULL OR "expiresAt" > ${at}::timestamptz)
        AND ("clickLimit" IS NULL OR "totalClicks" < "clickLimit")
      RETURNING "id", "destination"
    ), click AS (
      INSERT INTO "Click" ("linkId", "clickedAt", "trafficType", "country", "device", "referrerHost", "source")
      SELECT "id", ${at}::timestamptz, 'HUMAN', ${country}::text, ${device}::"Device", ${referrerHost}::text, ${source}::text
      FROM claim
    ), visitor AS (
      INSERT INTO "DailyVisitor" ("linkId", "day", "visitorHash")
      SELECT "id", ${day}::date, ${hash}::text FROM claim
      ON CONFLICT DO NOTHING
      RETURNING 1
    ), stat AS (
      INSERT INTO "DailyStat" ("linkId", "day", "clicks", "visitors")
      SELECT "id", ${day}::date, 1, (SELECT count(*)::int FROM visitor) FROM claim
      ON CONFLICT ("linkId", "day") DO UPDATE SET
        "clicks" = "DailyStat"."clicks" + 1,
        "visitors" = "DailyStat"."visitors" + EXCLUDED."visitors"
    )
    SELECT "destination" FROM claim
  `;
  return rows[0]?.destination ?? null;
}

/** For links without a limit: runs after the redirect, so visitors don't wait for it. */
export async function recordClick(click: ClickInput): Promise<void> {
  const { linkId, at, traffic, device, country, referrerHost, source } = click;

  // The limit ignores the browser name, which a script could change every time.
  const limitKey = visitorHash(env().VISITOR_HASH_SECRET, {
    scope: `click:${linkId}`,
    day: utcDay(at),
    ip: click.ip,
    agent: "",
  });
  if (!(await allowed("click", limitKey).catch(() => true))) return;

  if (traffic === "HUMAN") {
    await claimClick(click);
    return;
  }
  await db().$executeRaw`
    WITH click AS (
      INSERT INTO "Click" ("linkId", "clickedAt", "trafficType", "country", "device", "referrerHost", "source")
      VALUES (${linkId}::uuid, ${at}::timestamptz, ${traffic}::"TrafficType", ${country}::text, ${device}::"Device", ${referrerHost}::text, ${source}::text)
    )
    INSERT INTO "DailyStat" ("linkId", "day", "bots")
    VALUES (${linkId}::uuid, ${utcDay(at)}::date, 1)
    ON CONFLICT ("linkId", "day") DO UPDATE SET "bots" = "DailyStat"."bots" + 1
  `;
}
