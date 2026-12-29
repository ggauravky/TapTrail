import "server-only";
import { createHash } from "node:crypto";
import { after } from "next/server";
import { db } from "@/lib/db";
import { reportError } from "@/lib/errors";
import { noteUse, type Caller } from "@/lib/keys/caller";
import { CONNECTIONS_MAX, KEY_NAME_MAX } from "@/lib/keys/limits";
import type { Token } from "@/lib/mcp/token";

/**
 * One row for each person and app, beside their API keys. So limits, counts and
 * the admin panel treat both alike. No key has this hash: a key starts with "tt_".
 */
export const hashConnection = ({ userId, clientId }: Pick<Token, "userId" | "clientId">) =>
  createHash("sha256").update(`oauth:${userId}:${clientId}`).digest("hex");

type Row = { keyId: string; blocked: boolean; closed: boolean; lastUsedAt: Date | null };

const NAMELESS = "App without a name";

/** An app known by an address is called by its host, which it cannot invent. Others get their name a moment later. */
const firstName = (clientId: string) =>
  URL.canParse(clientId) ? new URL(clientId).hostname.slice(0, KEY_NAME_MAX) : NAMELESS;

/** Saves the name an app gave itself at Clerk. It runs after the answer, because an app may not wait for its first one. */
async function saveName(hash: string, clientId: string): Promise<void> {
  try {
    const { clerkClient } = await import("@clerk/nextjs/server");
    const { oauthApplications } = await clerkClient();
    const { data } = await oauthApplications.list({ nameQuery: clientId, limit: 10 });
    const name = data.find((app) => app.clientId === clientId)?.name.replace(/\s+/g, " ").trim();
    if (name) await db().apiKey.updateMany({ where: { hash }, data: { name: name.slice(0, KEY_NAME_MAX) } });
  } catch (error) {
    await reportError("Name of an app", error);
  }
}

/** Asked for every request and never cached, so a disconnected app stops at once. */
export async function findConnection(token: Token): Promise<Caller | "disconnected" | "full" | "gone"> {
  const { userId, clientId, scopes } = token;
  const hash = hashConnection(token);
  const read = async () => {
    const [row] = await db().$queryRaw<Row[]>`
      SELECT k."id" AS "keyId", u."blockedAt" IS NOT NULL AS "blocked", k."revokedAt" IS NOT NULL AS "closed", k."lastUsedAt"
      FROM "ApiKey" k JOIN "User" u ON u."id" = k."ownerId"
      WHERE k."hash" = ${hash} AND k."ownerId" = ${userId} AND u."deletedAt" IS NULL
    `;
    return row;
  };

  let row = await read();
  if (!row) {
    const name = firstName(clientId);
    const problem = await db().$transaction(async (tx) => {
      await tx.user.createMany({ data: { id: userId }, skipDuplicates: true });
      // Holds the account, so many new apps at once cannot pass the limit.
      const [user] = await tx.$queryRaw<{ gone: boolean }[]>`
        SELECT "deletedAt" IS NOT NULL AS "gone" FROM "User" WHERE "id" = ${userId} FOR UPDATE
      `;
      if (!user || user.gone) return "gone";
      // Another request of the same app may have been first.
      if (await tx.apiKey.findUnique({ where: { hash }, select: { id: true } })) return null;
      const active = await tx.apiKey.count({ where: { ownerId: userId, clientId: { not: null }, revokedAt: null } });
      if (active >= CONNECTIONS_MAX) return "full";
      await tx.apiKey.create({ data: { ownerId: userId, name, hash, ending: clientId.slice(-4).padStart(4, "-"), clientId } });
      return null;
    });
    if (problem) return problem;
    if (name === NAMELESS) after(() => saveName(hash, clientId));
    row = await read();
    if (!row) return "gone";
  }
  if (row.closed) return "disconnected";
  const caller = { keyId: row.keyId, userId, blocked: row.blocked, scopes };
  noteUse(caller, row.lastUsedAt);
  return caller;
}
