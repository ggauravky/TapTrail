import "server-only";
import { io } from "next/cache";
import { db } from "@/lib/db";

/** For the page of the owner. The hash stays here. */
export async function listKeys(ownerId: string) {
  await io(); // Never while prerendering, see lib/db.ts.
  const keys = await db().apiKey.findMany({
    where: { ownerId, revokedAt: null },
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, ending: true, createdAt: true, lastUsedAt: true },
  });
  return keys.map((key) => ({
    ...key,
    createdAt: key.createdAt.toISOString(),
    lastUsedAt: key.lastUsedAt?.toISOString() ?? null,
  }));
}

export type KeyItem = Awaited<ReturnType<typeof listKeys>>[number];
