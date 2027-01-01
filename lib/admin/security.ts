import "server-only";
import { io } from "next/cache";
import { findPeople } from "@/lib/admin/people";
import { db } from "@/lib/db";
import { isKind, kinds, type SecurityKind } from "@/lib/security/kinds";
import { pauses, type PauseName } from "@/lib/security/pauses";

const HOUR = 3_600_000;
export const HOURS = 24;
/** Many ad blockers stop the browser check, so on its own it says nothing about an attack. */
const quiet = new Set<SecurityKind>(["browserCheck"]);
const attacks = (Object.keys(kinds) as SecurityKind[]).filter((kind) => kinds[kind].level === "attack" && !quiet.has(kind));
/** Below this many in an hour it is the usual noise of the internet. */
const NOISE = 100;

export type KindRow = { kind: SecurityKind; day: number; week: number; month: number };

const hourOf = (time: number) => new Date(Math.floor(time / HOUR) * HOUR);

export async function getSecurity() {
  await io();
  const now = Date.now();
  const [day, week, month] = [hourOf(now - (HOURS - 1) * HOUR), hourOf(now - 7 * 24 * HOUR), hourOf(now - 30 * 24 * HOUR)];
  const [rows, hours, accounts, switches] = await Promise.all([
    db().$queryRaw<{ kind: string; day: number; week: number; month: number }[]>`
      SELECT "kind", coalesce(sum("count") FILTER (WHERE "hour" >= ${day}::timestamptz), 0)::float8 AS "day",
        coalesce(sum("count") FILTER (WHERE "hour" >= ${week}::timestamptz), 0)::float8 AS "week",
        sum("count")::float8 AS "month"
      FROM "SecurityCount" WHERE "hour" >= ${month}::timestamptz GROUP BY "kind"`,
    db().$queryRaw<{ hour: Date; count: number }[]>`
      SELECT "hour", sum("count")::float8 AS "count" FROM "SecurityCount"
      WHERE "hour" >= ${day}::timestamptz AND "kind" = ANY(${attacks}::text[]) GROUP BY "hour"`,
    db().$queryRaw<{ userId: string; count: number; kinds: string[] }[]>`
      SELECT "userId", sum("count")::float8 AS "count", array_agg(DISTINCT "kind") AS "kinds" FROM "SecurityCount"
      WHERE "hour" >= ${week}::timestamptz AND "userId" <> '' GROUP BY "userId" ORDER BY 2 DESC, 1 LIMIT 10`,
    db().pause.findMany(),
  ]);
  const people = await findPeople(accounts.map(({ userId }) => userId));
  const at = new Map(hours.map(({ hour, count }) => [hour.getTime(), count]));
  const perHour = Array.from({ length: HOURS }, (_, index) => {
    const hour = day.getTime() + index * HOUR;
    return { hour: new Date(hour).toISOString(), count: at.get(hour) ?? 0 };
  });
  const since = new Map(switches.map((row) => [row.name, row.since]));
  // The hour before counts too, or every full hour would look calm.
  const recent = Math.max(perHour[HOURS - 1].count, perHour[HOURS - 2].count);
  return {
    unusual: recent >= NOISE ? recent : null,
    perHour,
    kinds: rows.filter((row): row is KindRow => isKind(row.kind)).sort((a, b) => b.day - a.day || b.week - a.week || b.month - a.month),
    accounts: accounts.map(({ userId, count, kinds: names }) => ({
      id: userId,
      email: people.get(userId)?.email ?? null,
      count,
      kinds: names.filter(isKind).map((kind) => kinds[kind].name),
    })),
    pauses: (Object.keys(pauses) as PauseName[]).map((name) => ({ id: name, ...pauses[name], since: since.get(name)?.toISOString() ?? null })),
  };
}

/** For the first admin page: only what needs a look now. */
export async function getSecurityNotice(): Promise<{ recent: number | null; paused: string[] }> {
  await io();
  const from = hourOf(Date.now() - HOUR);
  const [[row], closed] = await Promise.all([
    db().$queryRaw<{ most: number }[]>`
      SELECT coalesce(max("sum"), 0)::float8 AS "most" FROM (
        SELECT sum("count") AS "sum" FROM "SecurityCount"
        WHERE "hour" >= ${from}::timestamptz AND "kind" = ANY(${attacks}::text[]) GROUP BY "hour") h`,
    db().pause.findMany({ where: { since: { not: null } }, select: { name: true } }),
  ]);
  return {
    recent: row.most >= NOISE ? row.most : null,
    paused: closed.flatMap(({ name }) => (Object.hasOwn(pauses, name) ? [pauses[name as PauseName].name] : [])),
  };
}

/** Null when there is neither an account nor anything it left behind. */
export async function getUser(id: string) {
  await io();
  const month = hourOf(Date.now() - 30 * 24 * HOUR);
  const now = new Date();
  const [people, row, links, sessions, access, reports, pageReports, page, limits, actions] = await Promise.all([
    findPeople([id]),
    db().user.findUnique({ where: { id }, select: { blockedAt: true, deletedAt: true, lastActiveAt: true } }),
    db().link.aggregate({ where: { ownerId: id }, _count: { _all: true }, _sum: { totalClicks: true } }),
    db().authSession.aggregate({ where: { userId: id, expiresAt: { gt: now } }, _count: { _all: true }, _max: { createdAt: true } }),
    db().apiKey.findMany({ where: { ownerId: id, revokedAt: null }, select: { clientId: true } }),
    db().report.count({ where: { link: { ownerId: id } } }),
    db().pageReport.count({ where: { page: { ownerId: id } } }),
    db().bioPage.findUnique({ where: { ownerId: id }, select: { name: true } }),
    db().$queryRaw<{ kind: string; count: number; last: Date }[]>`
      SELECT "kind", sum("count")::float8 AS "count", max("hour") AS "last" FROM "SecurityCount"
      WHERE "userId" = ${id} AND "hour" >= ${month}::timestamptz GROUP BY "kind" ORDER BY 2 DESC`,
    db().adminAction.findMany({ where: { targetId: id }, orderBy: [{ at: "desc" }, { id: "desc" }], take: 10 }),
  ]);
  const person = people.get(id) ?? null;
  if (!person && !row) return null;
  const apps = access.filter((key) => key.clientId !== null).length;
  return {
    person,
    blocked: row?.blockedAt != null,
    deleted: row?.deletedAt != null,
    lastActive: row?.lastActiveAt?.toISOString() ?? null,
    links: links._count._all,
    clicks: links._sum.totalClicks ?? 0,
    sessions: sessions._count._all,
    lastSignIn: sessions._max.createdAt?.toISOString() ?? null,
    apps,
    keys: access.length - apps,
    reports: reports + pageReports,
    page: page?.name ?? null,
    limits: limits.flatMap(({ kind, count, last }) => (isKind(kind) ? [{ ...kinds[kind], kind, count, last: last.toISOString() }] : [])),
    actions: actions.map(({ id: key, at, action, adminEmail }) => ({ key, at: at.toISOString(), action, adminEmail })),
  };
}
