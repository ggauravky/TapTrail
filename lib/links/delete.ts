import "server-only";
import type { Prisma } from "@/lib/generated/prisma/client";

/**
 * Marks links as deleted and returns their names. The rows stay, so a name is
 * never given out again. The link is also turned off with the same time stamp:
 * an older version of the app, which does not know "deletedAt", keeps it closed.
 * Pass the owner when they delete their own links; admins may delete any.
 */
export async function markDeleted(
  tx: Prisma.TransactionClient,
  ids: string[],
  by: string,
  ownerId: string | null,
): Promise<string[]> {
  const at = new Date();
  const rows = await tx.$queryRaw<{ code: string }[]>`
    UPDATE "Link" SET
      "deletedAt" = ${at}::timestamptz,
      "deletedBy" = ${by}::text,
      "disabledAt" = coalesce("disabledAt", ${at}::timestamptz),
      "updatedAt" = ${at}::timestamptz
    WHERE "id" = ANY(${ids}::uuid[]) AND "deletedAt" IS NULL
      AND (${ownerId}::text IS NULL OR "ownerId" = ${ownerId}::text)
    RETURNING "code"`;
  return rows.map((row) => row.code);
}

/** Turns off the links that work, and returns their names. */
export async function markOff(tx: Prisma.TransactionClient, ids: string[], ownerId: string): Promise<string[]> {
  const at = new Date();
  const rows = await tx.$queryRaw<{ code: string }[]>`
    UPDATE "Link" SET "disabledAt" = ${at}::timestamptz, "updatedAt" = ${at}::timestamptz
    WHERE "id" = ANY(${ids}::uuid[]) AND "ownerId" = ${ownerId}::text
      AND "deletedAt" IS NULL AND "blockedAt" IS NULL AND "disabledAt" IS NULL
    RETURNING "code"`;
  return rows.map((row) => row.code);
}

/**
 * Brings a link back as it was: off when its owner had turned it off before.
 * A block of the link or its owner, and a deleted account, are left alone and
 * keep it closed. Returns false when the link was not deleted.
 */
export async function unmarkDeleted(tx: Prisma.TransactionClient, id: string): Promise<boolean> {
  const count = await tx.$executeRaw`
    UPDATE "Link" SET
      "deletedAt" = NULL,
      "deletedBy" = NULL,
      "disabledAt" = CASE WHEN "disabledAt" = "deletedAt" THEN NULL ELSE "disabledAt" END,
      "updatedAt" = ${new Date()}::timestamptz
    WHERE "id" = ${id}::uuid AND "deletedAt" IS NOT NULL`;
  return count > 0;
}

