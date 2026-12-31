import "server-only";
import { FAILED_DAYS, type Outcome } from "@/lib/checks/result";
import { db } from "@/lib/db";
import { Prisma } from "@/lib/generated/prisma/client";

const HOUR = 3_600_000;
/** A link that works is looked at once a week. */
const CALM_MS = 6.5 * 24 * HOUR;
/** One that failed again the next night. A little less than a day, because runs start at uneven minutes. */
const FAILED_MS = 20 * HOUR;
/** So one busy account or one website does not take the whole run, and no website gets many visits at once. */
const PER_OWNER = 50;
const PER_HOST = 20;

/** Three failed days for the address the link has now. For a query with "LinkCheck" as c and "Link" as l. */
export const broken = Prisma.sql`coalesce(NOT c."paused" AND c."result" = 'failed' AND c."failedDays" >= ${FAILED_DAYS}::int AND c."destination" = l."destination", false)`;

/** The link opens for visitors. The same rules as linkState() in lib/links/state.ts, without the account. */
export const working = (now: Date) =>
  Prisma.sql`(l."blockedAt" IS NULL AND l."disabledAt" IS NULL AND (l."expiresAt" IS NULL OR l."expiresAt" > ${now}::timestamptz) AND (l."clickLimit" IS NULL OR l."totalClicks" < l."clickLimit"))`;

export type DueLink = { id: string; destination: string; host: string };

/**
 * Links whose turn it is: first those that failed once or twice, then the ones
 * nobody has looked at for the longest time. Pictures stay out, TapTrail shows them itself.
 */
export function dueLinks(now: Date, take: number): Promise<DueLink[]> {
  const calm = new Date(now.getTime() - CALM_MS), failed = new Date(now.getTime() - FAILED_MS);
  return db().$queryRaw<DueLink[]>`
    WITH due AS (
      SELECT l."id", l."destination", coalesce(l."host", '') AS "host", l."ownerId", c."checkedAt",
        coalesce(c."result" = 'failed' AND c."failedDays" < ${FAILED_DAYS}::int AND c."destination" = l."destination", false) AS "doubt"
      FROM "Link" l
      JOIN "User" u ON u."id" = l."ownerId"
      LEFT JOIN "LinkCheck" c ON c."linkId" = l."id"
      LEFT JOIN "LinkImage" i ON i."linkId" = l."id"
      WHERE l."deletedAt" IS NULL AND ${working(now)} AND u."blockedAt" IS NULL AND u."deletedAt" IS NULL
        AND i."id" IS NULL AND NOT coalesce(c."paused", false)
        AND (c."checkedAt" IS NULL OR c."destination" <> l."destination"
          OR c."checkedAt" < CASE WHEN c."result" = 'failed' THEN ${failed}::timestamptz ELSE ${calm}::timestamptz END)
    ), sites AS (
      SELECT *, row_number() OVER (PARTITION BY "host" ORDER BY "doubt" DESC, "checkedAt" NULLS FIRST, "id") AS "ofHost" FROM due
    ), owners AS (
      -- After the limit per website, so links that wait there do not use up the turns of their owner.
      SELECT *, row_number() OVER (PARTITION BY "ownerId" ORDER BY "doubt" DESC, "checkedAt" NULLS FIRST, "id") AS "ofOwner"
      FROM sites WHERE "ofHost" <= ${PER_HOST}::int
    )
    SELECT "id", "destination", "host" FROM owners
    WHERE "ofOwner" <= ${PER_OWNER}::int
    ORDER BY "doubt" DESC, "checkedAt" NULLS FIRST, "id"
    LIMIT ${take}::int`;
}

/**
 * Saves what a check found. A failed day counts once, however often someone
 * presses "Check now". One good answer starts the count again. An unclear answer
 * changes nothing about it. If the address was changed meanwhile, nothing is saved.
 */
export async function saveCheck(link: Pick<DueLink, "id" | "destination">, { result, reason, status }: Outcome, at: Date): Promise<boolean> {
  const failed = result === "failed";
  const day = at.toISOString().slice(0, 10);
  const saved = await db().$executeRaw`
    INSERT INTO "LinkCheck" AS c ("linkId", "destination", "checkedAt", "result", "reason", "status", "failedDays", "failedOn")
    SELECT l."id", l."destination", ${at}::timestamptz, ${result}, ${reason}, ${status}::smallint, ${failed ? 1 : 0}::smallint, ${failed ? day : null}::date
    FROM "Link" l
    WHERE l."id" = ${link.id}::uuid AND l."destination" = ${link.destination} AND l."deletedAt" IS NULL
    ON CONFLICT ("linkId") DO UPDATE SET
      "destination" = EXCLUDED."destination",
      "checkedAt" = EXCLUDED."checkedAt",
      "result" = EXCLUDED."result",
      "reason" = EXCLUDED."reason",
      "status" = EXCLUDED."status",
      "failedDays" = CASE
        WHEN EXCLUDED."result" = 'ok' OR c."destination" <> EXCLUDED."destination" THEN EXCLUDED."failedDays"
        WHEN EXCLUDED."result" = 'failed' AND (c."failedOn" IS NULL OR c."failedOn" < EXCLUDED."failedOn")
          THEN least(c."failedDays" + 1, 1000)
        ELSE c."failedDays" END,
      "failedOn" = CASE
        WHEN EXCLUDED."result" = 'ok' OR c."destination" <> EXCLUDED."destination" THEN EXCLUDED."failedOn"
        ELSE coalesce(EXCLUDED."failedOn", c."failedOn") END
    WHERE c."checkedAt" IS NULL OR c."checkedAt" <= EXCLUDED."checkedAt"`;
  return saved > 0;
}

/** Turns the check of one link off or on. Nothing about the link itself changes. */
export async function pauseChecks(ownerId: string, id: string, paused: boolean): Promise<boolean> {
  const saved = await db().$executeRaw`
    INSERT INTO "LinkCheck" ("linkId", "destination", "paused")
    SELECT "id", "destination", ${paused} FROM "Link"
    WHERE "id" = ${id}::uuid AND "ownerId" = ${ownerId} AND "deletedAt" IS NULL
    ON CONFLICT ("linkId") DO UPDATE SET "paused" = EXCLUDED."paused"`;
  return saved > 0;
}

/** For the admin panel. */
export async function checkTotals(): Promise<{ broken: number; checked: number; last: Date | null }> {
  const [row] = await db().$queryRaw<{ broken: number; checked: number; last: Date | null }[]>`
    SELECT count(*) FILTER (WHERE ${broken} AND ${working(new Date())})::int AS "broken",
      count(*) FILTER (WHERE c."checkedAt" > now() - interval '7 days')::int AS "checked", max(c."checkedAt") AS "last"
    FROM "LinkCheck" c JOIN "Link" l ON l."id" = c."linkId" WHERE l."deletedAt" IS NULL`;
  return row;
}
