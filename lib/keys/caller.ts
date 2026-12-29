import "server-only";
import { after } from "next/server";
import { markActive } from "@/lib/activity";
import { db } from "@/lib/db";
import { reportError } from "@/lib/errors";
import { hashKey } from "@/lib/keys/key";
import { SCOPES, type Scope } from "@/lib/mcp/scopes";

/** Who a request speaks for, and what it may do. `keyId` is the ID of the key, or of the connection of an app that signed in. */
export type Caller = { keyId: string; userId: string; blocked: boolean; scopes: readonly Scope[] };

type Row = Omit<Caller, "scopes"> & { lastUsedAt: Date | null };

/**
 * Asked for every request and never cached, so a revoked key stops at once. One
 * query answers both questions: is the key good, and does its account still exist?
 */
export async function findCaller(key: string): Promise<Caller | null> {
  const [row] = await db().$queryRaw<Row[]>`
    SELECT k."id" AS "keyId", k."ownerId" AS "userId", u."blockedAt" IS NOT NULL AS "blocked", k."lastUsedAt"
    FROM "ApiKey" k JOIN "User" u ON u."id" = k."ownerId"
    WHERE k."hash" = ${hashKey(key)} AND k."revokedAt" IS NULL AND u."deletedAt" IS NULL
  `;
  if (!row) return null;
  const { lastUsedAt, ...rest } = row;
  const caller = { ...rest, scopes: SCOPES };
  noteUse(caller, lastUsedAt);
  return caller;
}

const PAUSE = 5 * 60_000;

/** After the answer, and not for every request: people only want to know about when. */
export function noteUse({ keyId, userId }: Pick<Caller, "keyId" | "userId">, last: Date | null): void {
  const now = new Date();
  if (last && now.getTime() - last.getTime() < PAUSE) return;
  after(async () => {
    try {
      await db().apiKey.updateMany({ where: { id: keyId }, data: { lastUsedAt: now } });
    } catch (error) {
      await reportError("Note key use", error);
    }
  });
  markActive(userId);
}
