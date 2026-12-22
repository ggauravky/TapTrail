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
  ip: string;
  agent: string;
};

/**
 * One SQL statement, so the click, the visitor and both counters are saved
 * together or not at all, and parallel clicks each add exactly one.
 */
export async function recordClick(click: ClickInput): Promise<void> {
  const { linkId, at, traffic, device, country, referrerHost } = click;

  const day = utcDay(at);
  const secret = env().VISITOR_HASH_SECRET;
  // The limit ignores the browser name, which a script could change every time.
  const limitKey = visitorHash(secret, { scope: `click:${linkId}`, day, ip: click.ip, agent: "" });
  if (!(await allowed("click", limitKey).catch(() => true))) return;

  if (traffic !== "HUMAN") {
    await db().click.create({
      data: { linkId, clickedAt: at, trafficType: traffic, device, country, referrerHost },
    });
    return;
  }

  const hash = visitorHash(secret, { scope: linkId, day, ip: click.ip, agent: click.agent });
  await db().$executeRaw`
    WITH click AS (
      INSERT INTO "Click" ("linkId", "clickedAt", "trafficType", "country", "device", "referrerHost")
      VALUES (${linkId}::uuid, ${at}, 'HUMAN', ${country}, ${device}::"Device", ${referrerHost})
    ), visitor AS (
      INSERT INTO "DailyVisitor" ("linkId", "day", "visitorHash")
      VALUES (${linkId}::uuid, ${day}::date, ${hash})
      ON CONFLICT DO NOTHING
      RETURNING 1
    ), total AS (
      UPDATE "Link" SET "totalClicks" = "totalClicks" + 1 WHERE "id" = ${linkId}::uuid
    )
    INSERT INTO "DailyStat" ("linkId", "day", "clicks", "visitors")
    VALUES (${linkId}::uuid, ${day}::date, 1, (SELECT count(*)::int FROM visitor))
    ON CONFLICT ("linkId", "day") DO UPDATE SET
      "clicks" = "DailyStat"."clicks" + 1,
      "visitors" = "DailyStat"."visitors" + EXCLUDED."visitors"
  `;
}
