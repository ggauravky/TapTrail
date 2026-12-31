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

/**
 * Apps that signed in. Those from before Better Auth are "waiting": nobody took their
 * access away, but they have to sign in once more.
 */
export async function listConnections(ownerId: string) {
  await io();
  const apps = await db().apiKey.findMany({
    where: { ownerId, clientId: { not: null } },
    orderBy: [{ revokedAt: { sort: "desc", nulls: "first" } }, { createdAt: "desc" }],
    take: CONNECTIONS_MAX + 10,
    select: { id: true, name: true, clientId: true, createdAt: true, lastUsedAt: true, revokedAt: true },
  });
  const allowed = await db().oauthConsent.findMany({ where: { userId: ownerId }, select: { clientId: true } });
  const known = new Set(allowed.map(({ clientId }) => clientId));
  return apps.map(({ revokedAt, clientId, ...app }) => ({
    ...app,
    createdAt: app.createdAt.toISOString(),
    lastUsedAt: app.lastUsedAt?.toISOString() ?? null,
    state: revokedAt ? ("off" as const) : known.has(clientId ?? "") ? ("on" as const) : ("waiting" as const),
  }));
}

export type ConnectionItem = Awaited<ReturnType<typeof listConnections>>[number];
