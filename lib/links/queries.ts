import "server-only";
import { cache } from "react";
import { z } from "zod";
import { db } from "@/lib/db";

export const LIST_LIMIT = 500;
export const isLinkId = (id: string) => z.uuid().safeParse(id).success;

export const listLinks = cache((ownerId: string) =>
  db().link.findMany({
    where: { ownerId },
    orderBy: { createdAt: "desc" },
    take: LIST_LIMIT,
    select: { id: true, code: true, destination: true, disabledAt: true, totalClicks: true },
  }),
);

/** The owner is part of the query, so another user's link simply is not found. */
export const getOwnLink = cache(async (ownerId: string, id: string) =>
  isLinkId(id) ? db().link.findFirst({ where: { id, ownerId } }) : null,
);
