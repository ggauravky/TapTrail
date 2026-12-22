import "server-only";
import { cache } from "react";
import { z } from "zod";
import type { LinkItem } from "@/components/link-actions";
import { db } from "@/lib/db";
import { shortUrl } from "@/lib/links/short-url";

export const LIST_LIMIT = 500;
export const isLinkId = (id: string) => z.uuid().safeParse(id).success;

const listLinks = cache((ownerId: string) =>
  db().link.findMany({
    where: { ownerId },
    orderBy: { createdAt: "desc" },
    take: LIST_LIMIT,
    select: { id: true, code: true, destination: true, disabledAt: true, totalClicks: true, createdAt: true },
  }),
);

/** The owner is part of the query, so another user's link simply is not found. */
export const getOwnLink = cache(async (ownerId: string, id: string) =>
  isLinkId(id) ? db().link.findFirst({ where: { id, ownerId } }) : null,
);

type Row = Awaited<ReturnType<typeof listLinks>>[number];

/** What the browser needs to show and change a link. */
export const toItem = (row: Row): LinkItem => ({
  id: row.id,
  code: row.code,
  url: shortUrl(row.code),
  destination: row.destination,
  active: !row.disabledAt,
  clicks: row.totalClicks,
  created: row.createdAt.toISOString(),
});

export const linkItems = async (ownerId: string) => (await listLinks(ownerId)).map(toItem);
