import "server-only";
import type { PasskeyItem } from "@/components/passkeys";
import { db } from "@/lib/db";

export async function listPasskeys(userId: string): Promise<PasskeyItem[]> {
  const rows = await db().authPasskey.findMany({ where: { userId }, select: { id: true, name: true, createdAt: true }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
  return rows.map(({ id, name, createdAt }) => ({ id, name: name || "Passkey", added: createdAt?.toISOString() ?? null }));
}
