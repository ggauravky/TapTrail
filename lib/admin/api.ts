import "server-only";
import { io } from "next/cache";
import { findOwners, matching } from "@/lib/admin/people";
import { PAGE } from "@/lib/admin/queries";
import { db } from "@/lib/db";
import type { Prisma } from "@/lib/generated/prisma/client";
import { isLinkId } from "@/lib/links/queries";
import { fillDays, rangeStart, type Range } from "@/lib/stats/series";

/** The public API and CSV uploads, as totals. Nobody here sees an address, a request or a file. */
export async function apiOverview(range: Range) {
  await io();
  const now = new Date();
  const start = rangeStart(now, range);
  const longer = { day: { gte: rangeStart(now, range * 2) } };
  const live = { revokedAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] } satisfies Prisma.ApiTokenWhereInput;
  const [days, keys, used, files, rows, links] = await Promise.all([
    db().apiDay.groupBy({ by: ["day"], where: longer, _sum: { requests: true, errors: true } }),
    db().apiToken.count({ where: live }),
    db().apiToken.count({ where: { ...live, lastUsedAt: { gte: start } } }),
    db().import.count({ where: { createdAt: { gte: start } } }),
    db().importRow.count({ where: { import: { createdAt: { gte: start } } } }),
    db().importRow.count({ where: { import: { createdAt: { gte: start } }, linkId: { not: null } } }),
  ]);
  const all = days.map((row) => ({ day: row.day.toISOString().slice(0, 10), clicks: row._sum.requests ?? 0, visitors: row._sum.requests ?? 0, errors: row._sum.errors ?? 0 }));
  const first = start.toISOString().slice(0, 10);
  const inRange = all.filter(({ day }) => day >= first);
  const sum = (part: typeof all, key: "clicks" | "errors") => part.reduce((total, row) => total + row[key], 0);
  return {
    keys,
    used,
    requests: sum(inRange, "clicks"),
    before: sum(all, "clicks") - sum(inRange, "clicks"),
    errors: sum(inRange, "errors"),
    series: fillDays(inRange.map(({ day, clicks, visitors }) => ({ day, clicks, visitors })), start, range),
    uploads: { files, rows, links },
  };
}

export type AdminToken = {
  id: string;
  name: string;
  ending: string;
  canWrite: boolean;
  owner: { id: string; name: string };
  state: "active" | "expired" | "revoked";
  made: string;
  lastUsed: string | null;
  requests: number;
  errors: number;
};

export async function searchTokens(query: string, range: Range, before: string) {
  await io();
  const text = query.trim().slice(0, 200);
  const where: Prisma.ApiTokenWhereInput[] = [];
  if (text) {
    const [people, teams] = await Promise.all([
      db().authUser.findMany({ where: matching(text), take: 100, select: { id: true } }),
      db().team.findMany({ where: { OR: [{ id: text }, { name: { contains: text, mode: "insensitive" } }] }, take: 100, select: { id: true } }),
    ]);
    where.push({ ownerId: { in: [...people, ...teams].map(({ id }) => id) } });
  }
  if (isLinkId(before)) where.push({ id: { lt: before } });
  const now = new Date();
  const rows = await db().apiToken.findMany({
    where: { AND: where },
    orderBy: { id: "desc" },
    take: PAGE + 1,
    select: {
      id: true, name: true, ending: true, canWrite: true, ownerId: true, createdAt: true, lastUsedAt: true, expiresAt: true, revokedAt: true,
      days: { where: { day: { gte: rangeStart(now, range) } }, select: { requests: true, errors: true } },
    },
  });
  const shown = rows.slice(0, PAGE);
  const owners = await findOwners(shown.map((row) => row.ownerId));
  return {
    next: rows.length > PAGE ? shown[PAGE - 1].id : null,
    tokens: shown.map((row): AdminToken => ({
      id: row.id, name: row.name, ending: row.ending, canWrite: row.canWrite,
      owner: { id: row.ownerId, name: owners.get(row.ownerId) ?? "Deleted account" },
      state: row.revokedAt ? "revoked" : row.expiresAt && row.expiresAt <= now ? "expired" : "active",
      made: row.createdAt.toISOString(),
      lastUsed: row.lastUsedAt?.toISOString() ?? null,
      requests: row.days.reduce((sum, day) => sum + day.requests, 0),
      errors: row.days.reduce((sum, day) => sum + day.errors, 0),
    })),
  };
}
