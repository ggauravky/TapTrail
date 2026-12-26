"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUserId } from "@/lib/auth";
import { db } from "@/lib/db";
import { reportError } from "@/lib/errors";
import type { Prisma } from "@/lib/generated/prisma/client";
import { colorProblem, designSchema, kitOf, NAME_MAX, type Design } from "@/lib/qr/design";
import { cleanPng, LOGO_BYTES } from "@/lib/qr/png";
import { allowed } from "@/lib/security/rate-limit";

const STYLES = 50;
/** Deleted styles stay stored, so they count here. */
const STYLES_EVER = 500;
const LOGOS = 20;

export type Saved = { ok: boolean; message: string; id?: string; logoId?: string | null };
/** A logo is stored already, or arrives as a PNG in base64. */
export type LogoInput = { id: string } | { png: string } | null;

const TOO_FAST = "That was a lot of changes at once. Wait a minute, then try again.";
const OFFLINE = "TapTrail could not save this. Try again in a moment.";
const no = (message: string): Saved => ({ ok: false, message });

/** Its message goes to the user. */
class Refused extends Error {}

const logoSchema = z
  .union([
    z.object({ id: z.uuid() }).strict(),
    z.object({ png: z.base64().max(Math.ceil(LOGO_BYTES / 3) * 4) }).strict(),
  ])
  .nullable();
const nameSchema = z
  .string()
  .transform((name) => name.normalize("NFC").trim().replace(/\s+/g, " "))
  .pipe(z.string().min(1).max(NAME_MAX));

async function storeLogo(tx: Prisma.TransactionClient, ownerId: string, logo: LogoInput): Promise<string | null> {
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
async function change(where: string, run: (tx: Prisma.TransactionClient, ownerId: string) => Promise<Saved>): Promise<Saved> {
  const ownerId = await requireUserId();
  try {
    if (!(await allowed("qr", ownerId))) return no(TOO_FAST);
    await db().user.createMany({ data: { id: ownerId }, skipDuplicates: true });
    const reply = await db().$transaction(async (tx) => {
      const [user] = await tx.$queryRaw<{ closed: boolean }[]>`
        SELECT "blockedAt" IS NOT NULL OR "deletedAt" IS NOT NULL AS closed FROM "User" WHERE id = ${ownerId} FOR UPDATE`;
      if (user.closed) throw new Refused("This account is blocked or deleted, so it cannot save anything.");
      return run(tx, ownerId);
    });
    if (reply.ok) revalidatePath("/dashboard/qr");
    return reply;
  } catch (error) {
    if (error instanceof Refused) return no(error.message);
    await reportError(where, error);
    return no(OFFLINE);
  }
}

function readDesign(input: unknown): Design | string {
  const design = designSchema.safeParse(input);
  if (!design.success) return "This style has settings that TapTrail does not know. Reload the page.";
  return colorProblem(design.data) ?? design.data;
}

/** A style with the same name is replaced. */
export async function saveStyle(input: { name: string; design: Design; logo: LogoInput }): Promise<Saved> {
  const name = nameSchema.safeParse(input?.name);
  if (!name.success) return no(`Give the style a name, up to ${NAME_MAX} characters.`);
  const design = readDesign(input.design);
  if (typeof design === "string") return no(design);
  const logo = logoSchema.safeParse(input.logo);
  if (!logo.success) return no("This logo could not be read. Try another picture.");

  return change("qr.saveStyle", async (tx, ownerId) => {
    const same = await tx.qrStyle.findFirst({
      where: { ownerId, deletedAt: null, name: { equals: name.data, mode: "insensitive" } },
      select: { id: true },
    });
    if (!same) {
      const [visible, ever] = await Promise.all([
        tx.qrStyle.count({ where: { ownerId, deletedAt: null } }),
        tx.qrStyle.count({ where: { ownerId } }),
      ]);
      if (visible >= STYLES) return no(`You can keep ${STYLES} styles. Delete one first.`);
      if (ever >= STYLES_EVER) return no("You cannot save more new styles. Change one you have by saving with its name.");
    }
    const data = { name: name.data, design, logoId: await storeLogo(tx, ownerId, logo.data) };
    const { id } = same
      ? await tx.qrStyle.update({ where: { id: same.id }, data, select: { id: true } })
      : await tx.qrStyle.create({ data: { ...data, ownerId }, select: { id: true } });
    return { ok: true, message: same ? `“${name.data}” updated.` : `“${name.data}” saved.`, id, logoId: data.logoId };
  });
}

/** Hides the style. It stays stored, like everything a user deletes. */
export async function deleteStyle(id: string): Promise<Saved> {
  if (!z.uuid().safeParse(id).success) return no("This style was not found.");
  return change("qr.deleteStyle", async (tx, ownerId) => {
    const { count } = await tx.qrStyle.updateMany({
      where: { id, ownerId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    return count ? { ok: true, message: "Style deleted." } : no("This style was not found.");
  });
}

/** Keeps the colours and the logo of a design as the user's brand kit. */
export async function saveKit(input: { design: Design; logo: LogoInput }): Promise<Saved> {
  const design = readDesign(input?.design);
  if (typeof design === "string") return no(design);
  const logo = logoSchema.safeParse(input.logo);
  if (!logo.success) return no("This logo could not be read. Try another picture.");

  return change("qr.saveKit", async (tx, ownerId) => {
    const data = { colors: kitOf(design), logoId: await storeLogo(tx, ownerId, logo.data) };
    await tx.brandKit.upsert({ where: { ownerId }, create: { ...data, ownerId }, update: data });
    return { ok: true, message: "Brand kit saved.", logoId: data.logoId };
  });
}
