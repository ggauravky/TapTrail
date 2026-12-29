import "server-only";
import { io } from "next/cache";
import { findPeople, type Person } from "@/lib/admin/people";
import { PAGE, searchUsers } from "@/lib/admin/queries";
import { db } from "@/lib/db";
import { reportError } from "@/lib/errors";
import { Prisma } from "@/lib/generated/prisma/client";
import { CONNECT } from "@/lib/mcp/tool-names";
import { redis, redisKey } from "@/lib/redis";
import { leftOf } from "@/lib/security/rate-limit";
import { fillDays, rangeStart, type Range } from "@/lib/stats/series";

/**
 * Use of AI assistants, for admins. "Tokens" are always an estimate: TapTrail sees
 * the text of requests and answers, never what an assistant really counts.
 */

const TTL_SECONDS = 60;
/** About four characters are one token in English text and JSON. */
const CHARACTERS_PER_TOKEN = 4;
const toTokens = (characters: number) => Math.round(characters / CHARACTERS_PER_TOKEN);

/** Connecting is not something a person asked for, so it is no call. Its size still counts. */
const sums = Prisma.sql`
  coalesce(sum("calls") FILTER (WHERE "tool" <> ${CONNECT}), 0)::float8 AS "calls",
  coalesce(sum("failed") FILTER (WHERE "tool" <> ${CONNECT}), 0)::float8 AS "failed",
  coalesce(sum("links"), 0)::float8 AS "links",
  coalesce(sum("sent"), 0)::float8 AS "sent",
  coalesce(sum("received"), 0)::float8 AS "received"`;
type Sums = { calls: number; failed: number; links: number; sent: number; received: number };

type DayRow = Sums & { day: string };
type ToolRow = { tool: string; calls: number; failed: number; characters: number; ms: number; slowest: number };
type AppRow = { app: string; calls: number };

const perDay = (where: Prisma.Sql) => db().$queryRaw<DayRow[]>`
  SELECT to_char("day", 'YYYY-MM-DD') AS "day", ${sums} FROM "AssistantUse" WHERE ${where} GROUP BY 1`;
const perTool = (where: Prisma.Sql) => db().$queryRaw<ToolRow[]>`
  SELECT "tool", sum("calls")::float8 AS "calls", sum("failed")::float8 AS "failed",
    sum("sent" + "received")::float8 AS "characters", sum("ms")::float8 AS "ms", max("slowest") AS "slowest"
  FROM "AssistantUse" WHERE ${where} GROUP BY 1 ORDER BY "characters" DESC, "tool"`;
const perApp = (where: Prisma.Sql) => db().$queryRaw<AppRow[]>`
  SELECT "app", sum("calls")::float8 AS "calls" FROM "AssistantUse"
  WHERE ${where} AND "tool" <> ${CONNECT} GROUP BY 1 ORDER BY "calls" DESC, "app"`;

/** What the overview and the page of one person share. `who` limits it to one person. */
async function readUse(range: Range, who: Prisma.Sql) {
  const now = new Date();
  const start = rangeStart(now, range);
  const firstDay = start.toISOString().slice(0, 10);
  const longer = Prisma.sql`"day" >= ${rangeStart(now, range * 2)}::date AND ${who}`;
  const inRange = Prisma.sql`"day" >= ${start}::date AND ${who}`;
  const [days, tools, apps] = await Promise.all([perDay(longer), perTool(inRange), perApp(inRange)]);

  const add = (rows: DayRow[]) => {
    const total = (key: keyof Sums) => rows.reduce((sum, row) => sum + row[key], 0);
    return {
      calls: total("calls"),
      failed: total("failed"),
      links: total("links"),
      written: toTokens(total("sent")),
      read: toTokens(total("received")),
    };
  };
  const current = days.filter(({ day }) => day >= firstDay);
  return {
    now: add(current),
    before: add(days.filter(({ day }) => day < firstDay)),
    // The chart shows two parts of each bar. Here the strong one is the calls that worked.
    series: fillDays(
      current.map(({ day, calls, failed }) => ({ day, clicks: calls, visitors: calls - failed })),
      start,
      range,
    ),
    tools: tools.map(({ characters, ms, ...tool }) => ({
      ...tool,
      tokens: toTokens(characters),
      average: Math.round(ms / Math.max(1, tool.calls)),
    })),
    apps,
  };
}

export type Use = Awaited<ReturnType<typeof readUse>>;

async function readOverview(range: Range) {
  const week = new Date(Date.now() - 7 * 86_400_000);
  const [use, [keys]] = await Promise.all([
    readUse(range, Prisma.sql`true`),
    db().$queryRaw<{ active: number; people: number; week: number }[]>`
      SELECT count(*) FILTER (WHERE "revokedAt" IS NULL)::int AS "active",
        count(DISTINCT "ownerId") FILTER (WHERE "revokedAt" IS NULL)::int AS "people",
        count(DISTINCT "ownerId") FILTER (WHERE "lastUsedAt" >= ${week}::timestamptz)::int AS "week"
      FROM "ApiKey"`,
  ]);
  return { ...use, keys };
}

type Overview = Awaited<ReturnType<typeof readOverview>>;

/** Kept for a minute, so opening the page often costs the database nothing. */
export async function getAssistantOverview(range: Range): Promise<Overview> {
  await io();
  const key = redisKey(`admin:assistants:${range}`);
  const cached = await redis().get<Overview>(key).catch(() => null);
  if (cached) return cached;
  const fresh = await readOverview(range);
  await redis().set(key, fresh, { ex: TTL_SECONDS }).catch(() => null);
  return fresh;
}

type UserRow = Sums & { id: string; keys: number; lastUsed: Date | null };

/** Everyone who ever made a key, most tokens first. */
export async function listAssistantUsers(range: Range, query: string, page: number) {
  await io();
  const found = query.trim() ? (await searchUsers(query, "all", 1)).users.map(({ id }) => id) : null;
  if (found?.length === 0) return { users: [], more: false };
  const start = rangeStart(new Date(), range);
  const rows = await db().$queryRaw<UserRow[]>`
    SELECT k.*, coalesce(u."calls", 0) AS "calls", coalesce(u."failed", 0) AS "failed", coalesce(u."links", 0) AS "links",
      coalesce(u."sent", 0) AS "sent", coalesce(u."received", 0) AS "received"
    FROM (
      SELECT "ownerId" AS "id", count(*) FILTER (WHERE "revokedAt" IS NULL)::int AS "keys", max("lastUsedAt") AS "lastUsed"
      FROM "ApiKey" ${found ? Prisma.sql`WHERE "ownerId" = ANY(${found})` : Prisma.empty} GROUP BY 1
    ) k LEFT JOIN (
      SELECT "ownerId", ${sums} FROM "AssistantUse" WHERE "day" >= ${start}::date GROUP BY 1
    ) u ON u."ownerId" = k."id"
    ORDER BY coalesce(u."sent" + u."received", 0) DESC, k."lastUsed" DESC NULLS LAST, k."id"
    LIMIT ${PAGE + 1} OFFSET ${(page - 1) * PAGE}`;
  const shown = rows.slice(0, PAGE);
  const people = await findPeople(shown.map(({ id }) => id));
  return {
    more: rows.length > PAGE,
    users: shown.map(({ sent, received, lastUsed, ...row }) => ({
      ...row,
      email: people.get(row.id)?.email ?? null,
      tokens: toTokens(sent + received),
      lastUsed: lastUsed?.toISOString() ?? null,
    })),
  };
}

type KeyRow = {
  id: string;
  name: string;
  ending: string;
  /** An app that signs in instead of sending a key. */
  signedIn: boolean;
  createdAt: Date;
  lastUsedAt: Date | null;
  revokedAt: Date | null;
  app: string | null;
  calls: number;
  characters: number;
};

/** Null for someone who never made a key. */
export async function getAssistantUser(id: string, range: Range) {
  await io();
  const start = rangeStart(new Date(), range);
  const [account, keys, use, person, left] = await Promise.all([
    db().user.findUnique({ where: { id }, select: { blockedAt: true, deletedAt: true } }),
    db().$queryRaw<KeyRow[]>`
      SELECT k."id", k."name", k."ending", k."clientId" IS NOT NULL AS "signedIn", k."createdAt", k."lastUsedAt", k."revokedAt",
        (SELECT a."app" FROM "AssistantUse" a WHERE a."keyId" = k."id" ORDER BY a."day" DESC LIMIT 1) AS "app",
        coalesce(sum(a."calls") FILTER (WHERE a."tool" <> ${CONNECT}), 0)::float8 AS "calls",
        coalesce(sum(a."sent" + a."received"), 0)::float8 AS "characters"
      FROM "ApiKey" k LEFT JOIN "AssistantUse" a ON a."keyId" = k."id" AND a."day" >= ${start}::date
      WHERE k."ownerId" = ${id} GROUP BY k."id"
      ORDER BY k."revokedAt" IS NOT NULL, k."createdAt" DESC LIMIT 50`,
    readUse(range, Prisma.sql`"ownerId" = ${id}`),
    // The numbers are still worth showing when Clerk or Redis does not answer.
    findPeople([id])
      .then((people): Person | null => people.get(id) ?? null)
      .catch(async (error: unknown) => {
        await reportError("Find person", error);
        return null;
      }),
    leftOf("mcpDay", id).catch(async (error: unknown) => {
      await reportError("Read limit", error);
      return null;
    }),
  ]);
  if (!account || keys.length === 0) return null;
  return {
    ...use,
    person,
    blocked: account.blockedAt !== null,
    deleted: account.deletedAt !== null,
    left,
    keys: keys.map(({ characters, createdAt, lastUsedAt, revokedAt, ...key }) => ({
      ...key,
      tokens: toTokens(characters),
      created: createdAt.toISOString(),
      lastUsed: lastUsedAt?.toISOString() ?? null,
      revoked: revokedAt?.toISOString() ?? null,
    })),
  };
}
