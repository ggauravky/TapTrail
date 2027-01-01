import "server-only";
import { io } from "next/cache";
import { cache } from "react";
import { z } from "zod";
import type { LinkItem } from "@/components/link-actions";
import { isBroken, toCheck, type CheckRow } from "@/lib/checks/result";
import { broken, working } from "@/lib/checks/store";
import { db } from "@/lib/db";
import { Prisma } from "@/lib/generated/prisma/client";
import { everything, PAGE_SIZE, wordsOf, type ListView } from "@/lib/links/list";
import { shortUrl } from "@/lib/links/short-url";
import { linkState, type LinkRules } from "@/lib/links/state";

export const isLinkId = (id: string) => z.uuid().safeParse(id).success;

/** The owner is part of the query, so another user's link, or a deleted one, simply is not found. */
export const getOwnLink = cache(async (ownerId: string, id: string) => {
  if (!isLinkId(id)) return null;
  await io(); // See lib/db.ts.
  return db().link.findFirst({
    where: { id, ownerId, deletedAt: null },
    include: {
      owner: { select: { blockedAt: true, deletedAt: true } },
      image: { select: { id: true, title: true } },
      check: true,
      campaign: { select: { id: true, name: true, removedAt: true } },
    },
  });
});

type Row = LinkRules & {
  id: string;
  code: string;
  destination: string;
  passwordHash: string | null;
  tags: string[];
  createdAt: Date;
  image: { id: string; title: string | null } | null;
  check: CheckRow | null;
  campaign: { id: string; name: string; removedAt: Date | null } | null;
};

/** What the browser needs to show and change a link. The password hash stays here. */
export const toItem = (row: Row, now: Date): LinkItem => ({
  id: row.id,
  code: row.code,
  url: shortUrl(row.code),
  destination: row.destination,
  image: row.image,
  state: linkState(row, now),
  // A link that is off or expired leads nowhere anyway.
  broken: linkState(row, now) === "on" && isBroken(toCheck(row.check, row.destination)),
  expiresAt: row.expiresAt?.toISOString() ?? null,
  clickLimit: row.clickLimit,
  locked: row.passwordHash !== null,
  tags: row.tags,
  campaign: row.campaign && !row.campaign.removedAt ? { id: row.campaign.id, name: row.campaign.name } : null,
  clicks: row.totalClicks,
  created: row.createdAt.toISOString(),
});

/** What people see of the target, as `leadsTo` in components/link-actions.tsx writes it. */
const target = Prisma.sql`CASE WHEN i."id" IS NULL THEN regexp_replace(l."destination", '^https?://', '') ELSE 'Image: ' || coalesce(i."title", '') END`;

/**
 * The links of a view. The list, its count and every action on "all matching" use
 * this one condition, so an action never reaches a link that the list does not show.
 * "On" follows linkState() in lib/links/state.ts.
 */
function matching(ownerId: string, view: ListView, now: Date): Prisma.Sql {
  const on = working(now);
  const parts = [Prisma.sql`l."ownerId" = ${ownerId} AND l."deletedAt" IS NULL`];
  if (view.show === "on") parts.push(on);
  if (view.show === "off") parts.push(Prisma.sql`NOT ${on}`);
  if (view.show === "broken") parts.push(on, broken);
  if (view.tag) parts.push(Prisma.sql`${view.tag} = ANY(l."tags")`);
  if (view.campaign) parts.push(Prisma.sql`l."campaignId" = ${view.campaign}::uuid`);
  // One line for each text, and a word has no line break, so it is never found across two of them.
  for (const word of wordsOf(view.q)) {
    parts.push(Prisma.sql`strpos(lower(concat_ws(E'\n', l."code", ${target}, array_to_string(l."tags", E'\n'))), ${word}) > 0`);
  }
  return Prisma.join(parts, " AND ");
}
const from = Prisma.sql`FROM "Link" l LEFT JOIN "LinkImage" i ON i."linkId" = l."id" LEFT JOIN "LinkCheck" c ON c."linkId" = l."id" LEFT JOIN "Campaign" g ON g."id" = l."campaignId" AND g."removedAt" IS NULL`;

type RawRow = Omit<Row, "owner" | "image" | "check" | "campaign"> & { check: Omit<CheckRow, "checkedAt"> & { checkedAt: string | null } | null; imageId: string | null; imageTitle: string | null; campaignId: string | null; campaignName: string | null };

/** `owner` is left out: blocked people never get here, see lib/auth.ts. */
async function rowsOf(ownerId: string, view: ListView, now: Date, take: number, skip: number): Promise<LinkItem[]> {
  const order = view.sort === "clicks" ? Prisma.sql`l."totalClicks" DESC, l."createdAt" DESC, l."id" DESC` : Prisma.sql`l."createdAt" DESC, l."id" DESC`;
  const rows = await db().$queryRaw<RawRow[]>`
    SELECT l."id", l."code", l."destination", l."disabledAt", l."blockedAt", l."expiresAt", l."clickLimit", l."passwordHash",
      l."tags", l."totalClicks", l."createdAt", i."id" AS "imageId", i."title" AS "imageTitle", g."id" AS "campaignId", g."name" AS "campaignName",
      CASE WHEN c."linkId" IS NULL THEN NULL ELSE to_jsonb(c) END AS "check"
    ${from} WHERE ${matching(ownerId, view, now)} ORDER BY ${order} LIMIT ${take} OFFSET ${skip}`;
  return rows.map(({ imageId, imageTitle, campaignId, campaignName, check, ...row }) =>
    toItem({ ...row, check: check && { ...check, checkedAt: check.checkedAt === null ? null : new Date(check.checkedAt) }, owner: { blockedAt: null, deletedAt: null }, image: imageId ? { id: imageId, title: imageTitle } : null, campaign: campaignId && campaignName !== null ? { id: campaignId, name: campaignName, removedAt: null } : null }, now),
  );
}

async function countMatching(ownerId: string, view: ListView, now: Date): Promise<number> {
  const [row] = await db().$queryRaw<{ count: number }[]>`SELECT count(*)::int AS "count" ${from} WHERE ${matching(ownerId, view, now)}`;
  return row?.count ?? 0;
}

/** All links of a person that are not deleted. */
export async function countLinks(ownerId: string): Promise<number> {
  await io();
  return db().link.count({ where: { ownerId, deletedAt: null } });
}

/** Links that work but lead to a page that has failed on three days. For the notice on the dashboard. */
export async function countBroken(ownerId: string): Promise<number> {
  await io();
  return countMatching(ownerId, { ...everything, show: "broken" }, new Date());
}

export type LinksPage = {
  links: LinkItem[];
  /** Matching links on all pages together. */
  found: number;
  /** The page that is shown. Lower than asked for when the list became shorter. */
  page: number;
  pages: number;
  /** Every tag of this person, for the filter. */
  tags: string[];
};

/** One page of a view. Tags come from all links, so a filter never hides the others. */
export async function linksPage(ownerId: string, view: ListView): Promise<LinksPage> {
  await io(); // The clock is read per request, never while prerendering.
  const now = new Date();
  const [asked, found, tags] = await Promise.all([
    rowsOf(ownerId, view, now, PAGE_SIZE, (view.page - 1) * PAGE_SIZE),
    countMatching(ownerId, view, now),
    db().$queryRaw<{ tag: string }[]>`SELECT DISTINCT unnest("tags") AS "tag" FROM "Link" WHERE "ownerId" = ${ownerId} AND "deletedAt" IS NULL`,
  ]);
  const pages = Math.max(1, Math.ceil(found / PAGE_SIZE));
  const page = Math.min(view.page, pages);
  const links = page === view.page ? asked : await rowsOf(ownerId, view, now, PAGE_SIZE, (page - 1) * PAGE_SIZE);
  return { links, found, page, pages, tags: tags.map(({ tag }) => tag).sort((a, b) => a.localeCompare(b)) };
}

export async function newestLinks(ownerId: string, take: number): Promise<LinkItem[]> {
  await io();
  return rowsOf(ownerId, everything, new Date(), take, 0);
}

/** The first links that a view finds. */
export const findOwnLinks = (ownerId: string, view: ListView, take: number) => rowsOf(ownerId, view, new Date(), take, 0);

/** For actions on "all matching". */
export async function matchingIds(ownerId: string, view: ListView): Promise<string[]> {
  const rows = await db().$queryRaw<{ id: string }[]>`SELECT l."id" ${from} WHERE ${matching(ownerId, view, new Date())}`;
  return rows.map(({ id }) => id);
}

/** The names of all matching links, in the order of the list. For QR codes. */
export async function matchingCodes(ownerId: string, view: ListView, take: number): Promise<string[]> {
  return (await rowsOf(ownerId, view, new Date(), take, 0)).map(({ code }) => code);
}
