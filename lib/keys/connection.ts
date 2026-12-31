import "server-only";
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import type { Prisma } from "@/lib/generated/prisma/client";
import { noteUse, type Caller } from "@/lib/keys/caller";
import { CONNECTIONS_MAX, KEY_NAME_MAX } from "@/lib/keys/limits";
import type { Token } from "@/lib/mcp/token";

/**
 * One row for each person and app, beside their API keys. So limits, counts and
 * the admin panel treat both alike. No key has this hash: a key starts with "tt_".
 */
export const hashConnection = ({ userId, clientId }: Pick<Token, "userId" | "clientId">) =>
  createHash("sha256").update(`oauth:${userId}:${clientId}`).digest("hex");

const NAMELESS = "App without a name";

/** An app known by an address is called by its host, which it cannot invent. Others choose their own name. */
export function appName(clientId: string, name: string | null): string {
  const shown = URL.canParse(clientId) ? new URL(clientId).hostname : name?.replace(/[\p{C}\s]+/gu, " ").trim();
  return shown?.slice(0, KEY_NAME_MAX) || NAMELESS;
}

/**
 * Lets an app in, for the first time or again after it was disconnected. Only for
 * a person who just said yes. Apps from before Better Auth cannot come back by
 * themselves, so they take no place here.
 */
export async function openConnection(userId: string, clientId: string, name: string): Promise<"open" | "full" | "gone"> {
  const hash = hashConnection({ userId, clientId });
  return db().$transaction(async (tx) => {
    await tx.user.createMany({ data: { id: userId }, skipDuplicates: true });
    // Holds the account, so many apps at once cannot pass the limit.
    const [user] = await tx.$queryRaw<{ gone: boolean }[]>`
      SELECT "deletedAt" IS NOT NULL AS "gone" FROM "User" WHERE "id" = ${userId} FOR UPDATE
    `;
    if (!user || user.gone) return "gone";
    const [others] = await tx.$queryRaw<{ count: number }[]>`
      SELECT COUNT(*)::int AS "count" FROM "ApiKey" k
      WHERE k."ownerId" = ${userId} AND k."clientId" IS NOT NULL AND k."revokedAt" IS NULL AND k."hash" <> ${hash}
        AND EXISTS (SELECT 1 FROM "OauthConsent" c WHERE c."userId" = k."ownerId" AND c."clientId" = k."clientId")
    `;
    if ((others?.count ?? 0) >= CONNECTIONS_MAX) return "full";
    await tx.apiKey.upsert({
      where: { hash },
      create: { ownerId: userId, name, hash, ending: clientId.slice(-4).padStart(4, "-"), clientId },
      update: { name, revokedAt: null },
    });
    return "open";
  });
}

/**
 * Stops an app at once: its next request is refused, it can no longer renew its
 * token, and it has to ask the person again. Nothing is erased.
 */
export async function closeConnection(userId: string, id: string): Promise<void> {
  await db().$transaction(async (tx) => {
    const row = await tx.apiKey.findFirst({ where: { id, ownerId: userId, clientId: { not: null } }, select: { clientId: true } });
    if (!row?.clientId) return;
    const which = { userId, clientId: row.clientId };
    const now = new Date();
    await tx.apiKey.updateMany({ where: { id, revokedAt: null }, data: { revokedAt: now } });
    await tx.oauthRefreshToken.updateMany({ where: { ...which, revoked: null }, data: { revoked: now } });
    // Permission for nothing, so Better Auth asks again.
    await tx.oauthConsent.updateMany({ where: which, data: { scopes: [], updatedAt: now } });
  });
}

/**
 * Ends every API key, app and passkey of a person. For an admin, when an account may be in the
 * wrong hands: whoever was in it could have added a passkey. Only the passkeys are erased.
 */
export async function closeAll(tx: Prisma.TransactionClient, userId: string): Promise<number> {
  const now = new Date();
  const { count } = await tx.apiKey.updateMany({ where: { ownerId: userId, revokedAt: null }, data: { revokedAt: now } });
  await tx.oauthRefreshToken.updateMany({ where: { userId, revoked: null }, data: { revoked: now } });
  await tx.oauthConsent.updateMany({ where: { userId }, data: { scopes: [], updatedAt: now } });
  const passkeys = await tx.authPasskey.deleteMany({ where: { userId } });
  return count + passkeys.count;
}

type Row = { keyId: string; blocked: boolean; closed: boolean; lastUsedAt: Date | null };

/** Asked for every request and never cached, so a disconnected app stops at once. Null when the person did not let it in. */
export async function findConnection(token: Token): Promise<Caller | null> {
  const { userId, scopes } = token;
  const [row] = await db().$queryRaw<Row[]>`
    SELECT k."id" AS "keyId", u."blockedAt" IS NOT NULL AS "blocked", k."revokedAt" IS NOT NULL AS "closed", k."lastUsedAt"
    FROM "ApiKey" k JOIN "User" u ON u."id" = k."ownerId"
    WHERE k."hash" = ${hashConnection(token)} AND k."ownerId" = ${userId} AND u."deletedAt" IS NULL
  `;
  if (!row || row.closed) return null;
  const caller = { keyId: row.keyId, userId, blocked: row.blocked, scopes };
  noteUse(caller, row.lastUsedAt);
  return caller;
}
