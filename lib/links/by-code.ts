import "server-only";
import { db } from "@/lib/db";

/**
 * Finds a link however its name was typed: "Menu" and "menu" are the same link.
 * Deleted links are left out. Uses the index on lower("code"), which Prisma cannot search by itself.
 */
export async function linkIdByCode(code: string): Promise<string | null> {
  const rows = await db().$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Link" WHERE lower("code") = ${code.toLowerCase()} AND "deletedAt" IS NULL`;
  return rows[0]?.id ?? null;
}
