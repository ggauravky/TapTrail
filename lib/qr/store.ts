import "server-only";
import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { reportError } from "@/lib/errors";
import type { Prisma } from "@/lib/generated/prisma/client";
import { NAME_MAX } from "@/lib/qr/design";
import { cleanPng, LOGO_BYTES } from "@/lib/qr/png";
import { allowed } from "@/lib/security/rate-limit";
import { actingSpace, Denied, hold } from "@/lib/teams/space";

/** Shared by everything a user saves in the QR studio. */

const LOGOS = 20;

export type Saved = { ok: boolean; message: string; id?: string; logoId?: string | null };
/** A logo is stored already, or arrives as a PNG in base64. */
export type LogoInput = { id: string } | { png: string } | null;

const TOO_FAST = "That was a lot of changes at once. Wait a minute, then try again.";
const OFFLINE = "TapTrail could not save this. Try again in a moment.";
export const no = (message: string): Saved => ({ ok: false, message });

/** Its message goes to the user. */
export class Refused extends Error {}

export const logoSchema = z
  .union([
    z.object({ id: z.uuid() }).strict(),
    z.object({ png: z.base64().max(Math.ceil(LOGO_BYTES / 3) * 4) }).strict(),
  ])
  .nullable();
export const nameSchema = z
  .string()
  .transform((name) => name.normalize("NFC").trim().replace(/\s+/g, " "))
  .pipe(z.string().min(1).max(NAME_MAX));

export async function storeLogo(tx: Prisma.TransactionClient, ownerId: string, logo: LogoInput): Promise<string | null> {
  if (!logo) return null;
  if ("id" in logo) {
    const own = await tx.qrLogo.findFirst({ where: { id: logo.id, ownerId }, select: { id: true } });
    if (!own) throw new Refused("This logo was not found. Upload it again.");
    return own.id;
  }
  const png = cleanPng(Buffer.from(logo.png, "base64"));
  if (!png) throw new Refused("This logo could not be read. Try another picture.");
  const hash = createHash("sha256").update(png).digest("hex");
  const known = await tx.qrLogo.findUnique({ where: { ownerId_hash: { ownerId, hash } }, select: { id: true } });
  if (known) return known.id;
  if ((await tx.qrLogo.count({ where: { ownerId } })) >= LOGOS) {
    throw new Refused(`You can store ${LOGOS} logos, including ones you no longer use. Choose one of those.`);
  }
  return (await tx.qrLogo.create({ data: { ownerId, png, hash }, select: { id: true } })).id;
}

/** Runs one change per user at a time, so limits also hold when two arrive together. */
export async function change<Reply extends Saved>(where: string, run: (tx: Prisma.TransactionClient, ownerId: string) => Promise<Reply>): Promise<Reply | Saved> {
  const space = await actingSpace();
  if ("refused" in space) return no(space.refused);
  const ownerId = space.id;
  try {
    if (!(await allowed("qr", space.userId))) return no(TOO_FAST);
    await db().user.createMany({ data: { id: ownerId }, skipDuplicates: true });
    const reply = await db().$transaction(async (tx) => {
      const [user] = await tx.$queryRaw<{ closed: boolean }[]>`
        SELECT "blockedAt" IS NOT NULL OR "deletedAt" IS NOT NULL AS closed FROM "User" WHERE id = ${ownerId} FOR UPDATE`;
      if (user.closed) throw new Refused(`This ${space.team ? "team" : "account"} is blocked or deleted, so it cannot save anything.`);
      await hold(tx, space);
      return run(tx, ownerId);
    });
    if (reply.ok) revalidatePath("/dashboard/links", "layout");
    return reply;
  } catch (error) {
    if (error instanceof Refused || error instanceof Denied) return no(error.message);
    await reportError(where, error);
    return no(OFFLINE);
  }
}
