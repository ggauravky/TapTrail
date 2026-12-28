import "server-only";
import { io } from "next/cache";
import { cache } from "react";
import { z } from "zod";
import type { LinkItem } from "@/components/link-actions";
import { db } from "@/lib/db";
import { shortUrl } from "@/lib/links/short-url";
import { linkState } from "@/lib/links/state";

export const LIST_LIMIT = 500;
export const isLinkId = (id: string) => z.uuid().safeParse(id).success;

const listLinks = cache((ownerId: string) =>
  db().link.findMany({
    where: { ownerId, deletedAt: null },
    orderBy: { createdAt: "desc" },
    take: LIST_LIMIT,
    select: {
      id: true,
      code: true,
      destination: true,
      disabledAt: true,
      blockedAt: true,
      owner: { select: { blockedAt: true, deletedAt: true } },
      expiresAt: true,
      clickLimit: true,
      passwordHash: true,
      tags: true,
      totalClicks: true,
      createdAt: true,
      image: { select: { id: true, title: true } },
    },
  }),
);

/** The owner is part of the query, so another user's link, or a deleted one, simply is not found. */
export const getOwnLink = cache(async (ownerId: string, id: string) => {
  if (!isLinkId(id)) return null;
  await io(); // See lib/db.ts.
  return db().link.findFirst({
    where: { id, ownerId, deletedAt: null },
    include: {
      owner: { select: { blockedAt: true, deletedAt: true } },
      image: { select: { id: true, title: true } },
    },
  });
});

type Row = Awaited<ReturnType<typeof listLinks>>[number];

/** What the browser needs to show and change a link. The password hash stays here. */
export const toItem = (row: Row, now: Date): LinkItem => ({
  id: row.id,
  code: row.code,
  url: shortUrl(row.code),
  destination: row.destination,
  image: row.image,
  state: linkState(row, now),
  expiresAt: row.expiresAt?.toISOString() ?? null,
  clickLimit: row.clickLimit,
  locked: row.passwordHash !== null,
  tags: row.tags,
  clicks: row.totalClicks,
  created: row.createdAt.toISOString(),
});

export async function linkItems(ownerId: string): Promise<LinkItem[]> {
  await io(); // The clock is read per request, never while prerendering.
  const now = new Date();
  return (await listLinks(ownerId)).map((row) => toItem(row, now));
}
