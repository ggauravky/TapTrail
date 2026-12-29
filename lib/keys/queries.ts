import "server-only";
import { io } from "next/cache";
import { db } from "@/lib/db";
import { CONNECTIONS_MAX } from "@/lib/keys/limits";

/** For the page of the owner. The hash stays here. */
export async function listKeys(ownerId: string) {
  await io(); // Never while prerendering, see lib/db.ts.
  const keys = await db().apiKey.findMany({
    where: { ownerId, clientId: null, revokedAt: null },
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

/** Apps that signed in. Disconnected ones stay on the list, so they can be allowed again. */
export async function listConnections(ownerId: string) {
  await io();
  const apps = await db().apiKey.findMany({
    where: { ownerId, clientId: { not: null } },
    orderBy: [{ revokedAt: { sort: "desc", nulls: "first" } }, { createdAt: "desc" }],
    take: CONNECTIONS_MAX + 10,
    select: { id: true, name: true, createdAt: true, lastUsedAt: true, revokedAt: true },
  });
  return apps.map(({ revokedAt, ...app }) => ({
    ...app,
    createdAt: app.createdAt.toISOString(),
    lastUsedAt: app.lastUsedAt?.toISOString() ?? null,
    connected: revokedAt === null,
  }));
}

export type ConnectionItem = Awaited<ReturnType<typeof listConnections>>[number];
