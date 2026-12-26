"use server";

import { z } from "zod";
import { designSource } from "@/lib/links/source";
import { contentSchema, TEMPLATES, type Content, type Template } from "@/lib/posters/content";
import { colorProblem, NAME_MAX } from "@/lib/qr/design";
import { change, logoSchema, nameSchema, no, storeLogo, type LogoInput, type Saved } from "@/lib/qr/store";

const POSTERS = 100;
/** Deleted designs stay stored, so they count here. */
const POSTERS_EVER = 1000;
const GONE = "This design was not found. It may have been deleted in another tab.";

export type SavedPoster = Saved & { tag?: string | null };

const newSchema = z.object({ linkId: z.uuid(), template: z.enum(TEMPLATES), separate: z.boolean() }).strict();

export type PosterInput = {
  name: string;
  content: Content;
  logo: LogoInput;
  /** An existing design keeps its link, template and tag. Those are set only for a new one. */
  target: { id: string } | { linkId: string; template: Template; separate: boolean };
};

export async function savePoster(input: PosterInput): Promise<SavedPoster> {
  const name = nameSchema.safeParse(input?.name);
  if (!name.success) return no(`Give the design a name, up to ${NAME_MAX} characters.`);
  const content = contentSchema.safeParse(input.content);
  if (!content.success) return no("Some text is too long, or a setting is not known. Check the fields, then try again.");
  const problem = content.data.code && colorProblem(content.data.code);
  if (problem) return no(problem);
  const logo = logoSchema.safeParse(input.logo);
  if (!logo.success) return no("This logo could not be read. Try another picture.");
  const known = z.object({ id: z.uuid() }).strict().safeParse(input.target);
  const fresh = newSchema.safeParse(input.target);

  return change("posters.save", async (tx, ownerId): Promise<SavedPoster> => {
    const values = async () => ({
      name: name.data,
      content: content.data,
      logoId: await storeLogo(tx, ownerId, logo.data),
    });
    if (known.success) {
      const own = await tx.qrPoster.findFirst({
        where: { id: known.data.id, ownerId, deletedAt: null, link: { deletedAt: null } },
        select: { id: true, tag: true },
      });
      if (!own) return no(GONE);
      const data = await values();
      await tx.qrPoster.update({ where: { id: own.id }, data });
      return { ok: true, message: `“${name.data}” updated.`, id: own.id, tag: own.tag, logoId: data.logoId };
    }
    if (!fresh.success) return no(GONE);

    const { linkId, template, separate } = fresh.data;
    const link = await tx.link.findFirst({ where: { id: linkId, ownerId, deletedAt: null }, select: { id: true } });
    if (!link) return no("This link was not found. It may have been deleted.");
    const [visible, ever] = await Promise.all([
      tx.qrPoster.count({ where: { ownerId, deletedAt: null } }),
      tx.qrPoster.count({ where: { ownerId } }),
    ]);
    if (visible >= POSTERS) return no(`You can keep ${POSTERS} designs. Delete one first.`);
    if (ever >= POSTERS_EVER) return no("You cannot save more new designs. Change one you already have.");

    let tag: string | null = null;
    for (let copy = 1; separate && !tag; copy++) {
      const wanted = designSource(name.data, copy);
      // Deleted designs keep their tag, and so do copies that were shared by hand with the same one.
      const [design, click] = await Promise.all([
        tx.qrPoster.findUnique({ where: { linkId_tag: { linkId, tag: wanted } }, select: { id: true } }),
        tx.click.findFirst({ where: { linkId, source: wanted }, select: { id: true } }),
      ]);
      if (!design && !click) tag = wanted;
    }
    const data = await values();
    const { id } = await tx.qrPoster.create({ data: { ...data, ownerId, linkId, template, tag }, select: { id: true } });
    return { ok: true, message: `“${name.data}” saved.`, id, tag, logoId: data.logoId };
  });
}

/** Hides the design. Its scans keep counting for the link. */
export async function deletePoster(id: string): Promise<Saved> {
  if (!z.uuid().safeParse(id).success) return no(GONE);
  return change("posters.delete", async (tx, ownerId): Promise<Saved> => {
    const { count } = await tx.qrPoster.updateMany({ where: { id, ownerId, deletedAt: null }, data: { deletedAt: new Date() } });
    return count ? { ok: true, message: "Design deleted." } : no(GONE);
  });
}
