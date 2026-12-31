import "server-only";
import type { Client, Place, TrafficType } from "@/lib/clicks/classify";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { networkOf } from "@/lib/security/network";
import { allowed } from "@/lib/security/rate-limit";
import { utcDay, visitorHash } from "@/lib/security/visitor";

export type ClickInput = Client & Place & {
  /** Random, made once per visit. However often it is saved, it counts once. */
  visitId: string;
  linkId: string;
  at: Date;
  traffic: TrafficType;
  referrerHost: string | null;
  source: string | null;
  ip: string;
  agent: string;
};

/** Pauses between tries. Someone waiting for a page gets an answer within seconds. */
const WHILE_WAITING = [150, 600];
const IN_BACKGROUND = [300, 2_000, 10_000];

/** Only for work that may run twice: an error does not say if the change was saved. */
async function retry<T>(work: () => Promise<T>, pauses: number[]): Promise<T> {
  for (const pause of pauses) {
    try {
      return await work();
    } catch {
      await new Promise((resolve) => setTimeout(resolve, pause));
    }
  }
  return work();
}

/** A visit that was already counted, and where it led. */
export async function countedVisit({ visitId, linkId }: Pick<ClickInput, "visitId" | "linkId">) {
  const row = await db().click.findUnique({
    where: { visitId, linkId, trafficType: "HUMAN" },
    select: { clickedAt: true, link: { select: { destination: true } } },
  });
  return row && { at: row.clickedAt, destination: row.link.destination };
}

/**
 * Counts one visit and returns where it leads, or null when the link is off,
 * expired or used up. The rules are checked by the same UPDATE that adds the
 * click: parallel visits wait for each other on the row, so a limit of 100 lets
 * exactly 100 through. Everything is one statement, saved together or not at all.
 * `redirected` visitors have already passed the rules, so only the link must exist.
 */
async function claimOnce(click: ClickInput, redirected: boolean): Promise<string | null> {
  const { visitId, linkId, at, device, browser, os, country, region, referrerHost, source } = click;
  const day = utcDay(at);
  const hash = visitorHash(env().VISITOR_HASH_SECRET, {
    scope: linkId,
    day,
    ip: click.ip,
    agent: click.agent,
  });
  // Only kept when the daily job is on, because nothing else would erase it.
  const network = env().CRON_SECRET
    ? visitorHash(env().VISITOR_HASH_SECRET, { scope: `network:${linkId}`, day, ip: click.ip, agent: "" })
    : null;
  // The same visit twice at one moment breaks the unique "visitId". That undoes
  // the whole statement, and the next try finds the visit already counted.
  const rows = await db().$queryRaw<{ destination: string }[]>`
    WITH claim AS (
      UPDATE "Link" SET "totalClicks" = "totalClicks" + 1
      WHERE "id" = ${linkId}::uuid
        AND NOT EXISTS (SELECT 1 FROM "Click" WHERE "visitId" = ${visitId}::uuid)
        AND (${redirected}::boolean OR (
          "deletedAt" IS NULL
          AND "disabledAt" IS NULL
          AND "blockedAt" IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM "User" WHERE "User"."id" = "Link"."ownerId" AND ("User"."blockedAt" IS NOT NULL OR "User"."deletedAt" IS NOT NULL)
          )
          AND ("expiresAt" IS NULL OR "expiresAt" > ${at}::timestamptz)
          AND ("clickLimit" IS NULL OR "totalClicks" < "clickLimit")
        ))
      RETURNING "id", "destination"
    ), click AS (
      INSERT INTO "Click" ("visitId", "linkId", "clickedAt", "trafficType", "country", "region", "device", "browser", "os", "referrerHost", "source", "networkHash")
      SELECT ${visitId}::uuid, "id", ${at}::timestamptz, 'HUMAN', ${country}::text, ${region}::text, ${device}::"Device", ${browser}::text, ${os}::text, ${referrerHost}::text, ${source}::text, ${network}::text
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
  // Nothing was claimed: the link is closed, or an earlier try got through.
  return rows[0]?.destination ?? (await countedVisit(click))?.destination ?? null;
}

export const claimClick = (click: ClickInput): Promise<string | null> =>
  retry(() => claimOnce(click, false), WHILE_WAITING);

/** For links without a limit: runs after the redirect, so visitors don't wait for it. */
export async function recordClick(click: ClickInput): Promise<void> {
  const { visitId, linkId, at, traffic, device, browser, os, country, region, referrerHost, source } = click;
  const human = traffic === "HUMAN";

  // The limit ignores the browser name, which a script could change every time.
  // Bots have their own, so they cannot use up the room of people beside them.
  const limitKey = visitorHash(env().VISITOR_HASH_SECRET, {
    scope: `${human ? "click" : "bot"}:${linkId}`,
    day: utcDay(at),
    ip: networkOf(click.ip),
    agent: "",
  });
  if (!(await allowed("click", limitKey).catch(() => true))) {
    // Not tried again: without a visit of its own, it could be added twice.
    if (human) await countSkipped(linkId, at);
    return;
  }

  if (human) {
    await retry(() => claimOnce(click, true), IN_BACKGROUND);
    return;
  }
  await retry(
    () => db().$executeRaw`
      WITH click AS (
        INSERT INTO "Click" ("visitId", "linkId", "clickedAt", "trafficType", "country", "region", "device", "browser", "os", "referrerHost", "source")
        VALUES (${visitId}::uuid, ${linkId}::uuid, ${at}::timestamptz, ${traffic}::"TrafficType", ${country}::text, ${region}::text, ${device}::"Device", ${browser}::text, ${os}::text, ${referrerHost}::text, ${source}::text)
        ON CONFLICT ("visitId") DO NOTHING
        RETURNING "linkId"
      )
      INSERT INTO "DailyStat" ("linkId", "day", "bots")
      SELECT "linkId", ${utcDay(at)}::date, 1 FROM click
      ON CONFLICT ("linkId", "day") DO UPDATE SET "bots" = "DailyStat"."bots" + 1
    `,
    IN_BACKGROUND,
  );
}

/** Keeps the number of visits left out by the limit, so the owner can see it. */
async function countSkipped(linkId: string, at: Date): Promise<void> {
  await db().$executeRaw`
    INSERT INTO "DailyStat" ("linkId", "day", "skipped") VALUES (${linkId}::uuid, ${utcDay(at)}::date, 1)
    ON CONFLICT ("linkId", "day") DO UPDATE SET "skipped" = "DailyStat"."skipped" + 1`;
}
