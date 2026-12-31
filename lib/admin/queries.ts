import "server-only";
import { io } from "next/cache";
import { findPeople, matching, personFields, toPerson, type Person } from "@/lib/admin/people";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import type { Prisma } from "@/lib/generated/prisma/client";
import { isLinkId } from "@/lib/links/queries";
import { linkState, type LinkState } from "@/lib/links/state";
import { codeFrom } from "@/lib/reports/reasons";

export const PAGE = 25;
const REPORTS = 200;

const linkFields = {
  id: true,
  code: true,
  destination: true,
  deletedAt: true,
  deletedBy: true,
  disabledAt: true,
  blockedAt: true,
  expiresAt: true,
  clickLimit: true,
  totalClicks: true,
  createdAt: true,
  image: { select: { id: true, erasedAt: true } },
  owner: { select: { id: true, blockedAt: true, deletedAt: true } },
} satisfies Prisma.LinkSelect;

type LinkRow = Prisma.LinkGetPayload<{ select: typeof linkFields }>;

export type AdminLink = {
  id: string;
  code: string;
  destination: string;
  image: { id: string; erased: boolean } | null;
  state: LinkState | "deleted";
  deleted: { at: string; byOwner: boolean } | null;
  /** Disabled itself, not only through its owner. */
  blocked: boolean;
  ownerBlocked: boolean;
  owner: { id: string; email: string };
  clicks: number;
  created: string;
};

const toAdminLink = (row: LinkRow, people: Map<string, Person>, now: Date): AdminLink => ({
  id: row.id,
  code: row.code,
  destination: row.destination,
  image: row.image && { id: row.image.id, erased: row.image.erasedAt !== null },
  state: row.deletedAt ? "deleted" : linkState(row, now),
  deleted: row.deletedAt && { at: row.deletedAt.toISOString(), byOwner: row.deletedBy === row.owner.id },
  blocked: row.blockedAt !== null,
  ownerBlocked: row.owner.blockedAt !== null,
  owner: { id: row.owner.id, email: people.get(row.owner.id)?.email ?? "Deleted account" },
  clicks: row.totalClicks,
  created: row.createdAt.toISOString(),
});

/** A whole short link can be pasted into the search too. */
function searchText(query: string): string {
  const text = query.trim().slice(0, 200);
  return codeFrom(text, env().NEXT_PUBLIC_APP_URL) ?? text;
}

export async function searchLinks(query: string, only: "all" | "blocked" | "deleted", owner: string, before: string) {
  await io(); // The clock is read per request, never while prerendering.
  const text = searchText(query);
  const where: Prisma.LinkWhereInput[] = [];
  if (text.includes("@")) {
    const found = await db().authUser.findMany({ where: matching(text), take: 100, select: { id: true } });
    where.push({ ownerId: { in: found.map((user) => user.id) } });
  } else if (text) {
    const contains = { contains: text, mode: "insensitive" as const };
    where.push({ OR: [{ code: contains }, { destination: contains }] });
  }
  if (owner) where.push({ ownerId: owner });
  if (only === "blocked") where.push({ OR: [{ blockedAt: { not: null } }, { owner: { blockedAt: { not: null } } }] });
  if (only === "deleted") where.push({ deletedAt: { not: null } });
  if (isLinkId(before)) where.push({ id: { lt: before } });

  // Ids start with the time, so this order is newest first and needs no extra index.
  const rows = await db().link.findMany({
    where: { AND: where },
    orderBy: { id: "desc" },
    take: PAGE + 1,
    select: linkFields,
  });
  const people = await findPeople(rows.map((row) => row.owner.id));
  const now = new Date();
  return {
    links: rows.slice(0, PAGE).map((row) => toAdminLink(row, people, now)),
    next: rows.length > PAGE ? rows[PAGE - 1].id : null,
  };
}

export type AdminUser = Person & {
  blocked: boolean;
  links: number;
  clicks: number;
  lastActive: string | null;
};

export async function searchUsers(query: string, only: "all" | "blocked", page: number) {
  await io();
  const text = query.trim().slice(0, 200);
  const offset = (page - 1) * PAGE;
  const where: Prisma.AuthUserWhereInput[] = text ? [matching(text)] : [];
  if (only === "blocked") {
    const blocked = await db().user.findMany({
      where: { blockedAt: { not: null } },
      orderBy: { blockedAt: "desc" },
      take: 100,
      select: { id: true },
    });
    if (blocked.length === 0) return { users: [], total: 0 };
    where.push({ id: { in: blocked.map((row) => row.id) } });
  }
  const [data, total] = await Promise.all([
    db().authUser.findMany({
      where: { AND: where },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: PAGE,
      skip: offset,
      select: personFields,
    }),
    db().authUser.count({ where: { AND: where } }),
  ]);

  const ids = data.map((user) => user.id);
  const [rows, sums] = await Promise.all([
    db().user.findMany({ where: { id: { in: ids } }, select: { id: true, blockedAt: true, lastActiveAt: true } }),
    db().link.groupBy({
      by: ["ownerId"],
      where: { ownerId: { in: ids } },
      _count: { _all: true },
      _sum: { totalClicks: true },
      _max: { createdAt: true },
    }),
  ]);
  const byId = new Map(rows.map((row) => [row.id, row]));
  const sumOf = new Map(sums.map((row) => [row.ownerId, row]));
  return {
    total,
    users: data.map((user): AdminUser => ({
      ...toPerson(user),
      blocked: Boolean(byId.get(user.id)?.blockedAt),
      // Accounts from before activity was recorded still have the time of their newest link.
      lastActive:
        (byId.get(user.id)?.lastActiveAt ?? sumOf.get(user.id)?._max.createdAt)?.toISOString() ?? null,
      links: sumOf.get(user.id)?._count._all ?? 0,
      clicks: sumOf.get(user.id)?._sum.totalClicks ?? 0,
    })),
  };
}

export async function listBlockedDomains() {
  await io();
  return db().blockedDomain.findMany({ orderBy: { createdAt: "desc" }, take: 500 });
}

/** Waiting reports, one entry per link, the longest waiting first. */
export async function openReports() {
  await io();
  const rows = await db().report.findMany({
    where: { closedAt: null },
    orderBy: { id: "asc" },
    take: REPORTS,
    select: {
      id: true,
      reason: true,
      details: true,
      destination: true,
      createdAt: true,
      link: { select: linkFields },
    },
  });
  const people = await findPeople(rows.map((row) => row.link.owner.id));
  const now = new Date();
  const cases = new Map<string, { link: AdminLink; reports: Omit<(typeof rows)[number], "link">[] }>();
  for (const { link, ...report } of rows) {
    const found = cases.get(link.id) ?? { link: toAdminLink(link, people, now), reports: [] };
    found.reports.push(report);
    cases.set(link.id, found);
  }
  return [...cases.values()];
}

export async function listActions(before: string) {
  await io();
  const rows = await db().adminAction.findMany({
    where: isLinkId(before) ? { id: { lt: before } } : undefined,
    orderBy: { id: "desc" },
    take: PAGE + 1,
  });
  return { rows: rows.slice(0, PAGE), next: rows.length > PAGE ? rows[PAGE - 1].id : null };
}
