import "server-only";
import { db } from "@/lib/db";
import { designSchema, kitSchema, type Design, type KitColors } from "@/lib/qr/design";

export type SavedStyle = { id: string; name: string; design: Design; logoId: string | null };
export type Kit = { colors: KitColors; logoId: string | null };

export async function listStyles(ownerId: string): Promise<SavedStyle[]> {
  const rows = await db().qrStyle.findMany({
    where: { ownerId, deletedAt: null },
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, design: true, logoId: true },
  });
  // A design that no longer fits the rules is left out instead of breaking the page.
  return rows.flatMap((row) => {
    const design = designSchema.safeParse(row.design);
    return design.success ? [{ ...row, design: design.data }] : [];
  });
}

export async function getKit(ownerId: string): Promise<Kit | null> {
  const row = await db().brandKit.findUnique({ where: { ownerId }, select: { colors: true, logoId: true } });
  const colors = kitSchema.safeParse(row?.colors);
  return row && colors.success ? { colors: colors.data, logoId: row.logoId } : null;
}

/** Only its owner can load a logo. */
export const getLogo = (ownerId: string, id: string) =>
  db().qrLogo.findFirst({ where: { id, ownerId }, select: { png: true } });
