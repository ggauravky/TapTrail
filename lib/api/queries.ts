import "server-only";
import { io } from "next/cache";
import { db } from "@/lib/db";
import { rangeStart } from "@/lib/stats/series";

export type TokenItem = {
  id: string;
  name: string;
  ending: string;
  canWrite: boolean;
  createdAt: string;
  lastUsedAt: string | null;
  expiresAt: string | null;
  expired: boolean;
  /** In the last 30 days. */
  requests: number;
  errors: number;
};

/** Keys that are not revoked, the newest first. Expired ones stay, so nobody wonders why a program stopped. */
export async function listTokens(ownerId: string): Promise<TokenItem[]> {
  await io(); // See lib/db.ts.
  const now = new Date();
  const rows = await db().apiToken.findMany({
    where: { ownerId, revokedAt: null },
    orderBy: { createdAt: "desc" },
    select: {
      id: true, name: true, ending: true, canWrite: true, createdAt: true, lastUsedAt: true, expiresAt: true,
      days: { where: { day: { gte: rangeStart(now, 30) } }, select: { requests: true, errors: true } },
    },
  });
  return rows.map(({ days, createdAt, lastUsedAt, expiresAt, ...row }) => ({
    ...row,
    createdAt: createdAt.toISOString(),
    lastUsedAt: lastUsedAt?.toISOString() ?? null,
    expiresAt: expiresAt?.toISOString() ?? null,
    expired: expiresAt !== null && expiresAt <= now,
    requests: days.reduce((sum, day) => sum + day.requests, 0),
    errors: days.reduce((sum, day) => sum + day.errors, 0),
  }));
}
