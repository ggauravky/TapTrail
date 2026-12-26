"use server";

import { z } from "zod";
import { colorProblem, designSchema, kitOf, NAME_MAX, type Design } from "@/lib/qr/design";
import { change, logoSchema, nameSchema, no, storeLogo, type LogoInput, type Saved } from "@/lib/qr/store";

const STYLES = 50;
/** Deleted styles stay stored, so they count here. */
const STYLES_EVER = 500;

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
