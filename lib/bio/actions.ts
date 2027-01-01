"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUserId } from "@/lib/auth";
import { refreshPages } from "@/lib/bio/cache";
import { ABOUT_MAX, cleanText, ITEM_TITLE_MAX, ITEMS_MAX, NAMES_PER_MONTH, PAGE_TITLE_MAX } from "@/lib/bio/limits";
import { checkName, NAME_TAKEN, shapeOf } from "@/lib/bio/names";
import { toChoice, type Choice } from "@/lib/bio/queries";
import { db } from "@/lib/db";
import { reportError } from "@/lib/errors";
import { Prisma } from "@/lib/generated/prisma/client";
import { OFFLINE, TOO_FAST, touchUser } from "@/lib/links/create";
import { everything } from "@/lib/links/list";
import { getOwnLink, isLinkId, linksPage, toItem } from "@/lib/links/queries";
import { isPaused, PAUSED } from "@/lib/security/pauses";
import { allowed } from "@/lib/security/rate-limit";

export type NameState = { ok?: boolean; message?: string; error?: string; at?: number };
export type SaveReply = { ok: boolean; message: string; /** Of the page as it is saved now. */ version?: number; at?: number };

const SLOW = "Saved. The page may show the old version for up to ten minutes.";
const BLOCKED_PAGE = "TapTrail disabled this page, so it cannot be changed.";
const OTHER_TAB = "This page was changed in another tab. Reload to see it. What you typed here is not saved.";

/** Limits that every change shares. Blocked and deleted accounts stop at requireUserId(). */
async function refusal(userId: string): Promise<string | null> {
  if (!(await allowed("change", userId))) return TOO_FAST;
  return (await isPaused("bioPages")) ? PAUSED.bioPages : null;
}

const isDuplicate = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

/** Makes the page with its first name, or gives it another one. Earlier names stay with the page. */
export async function claimName(_: NameState, data: FormData): Promise<NameState> {
  const userId = await requireUserId();
  const now = (state: NameState): NameState => ({ ...state, at: Date.now() });
  const typed = data.get("name");
  const checked = checkName(typeof typed === "string" ? typed : "");
  if (!checked.ok) return now({ error: checked.error });
  const name = checked.value;
  const shape = shapeOf(name);
  try {
    const refused = await refusal(userId);
    if (refused) return now({ message: refused });
    await touchUser(userId);
    const reply = await db().$transaction(async (tx): Promise<NameState & { pageId?: string }> => {
      // Held until the end, so two tabs cannot take more names than allowed.
      const [page] = await tx.$queryRaw<{ id: string; blockedAt: Date | null }[]>`
        SELECT "id", "blockedAt" FROM "BioPage" WHERE "ownerId" = ${userId} FOR UPDATE`;
      if (page?.blockedAt) return { message: BLOCKED_PAGE };
      const known = await tx.bioName.findUnique({ where: { shape }, select: { pageId: true } });
      if (known && known.pageId !== page?.id) return { error: NAME_TAKEN };
      if (!page) {
        const made = await tx.bioPage.create({ data: { ownerId: userId, name, names: { create: { shape, name } } }, select: { id: true } });
        return { ok: true, pageId: made.id };
      }
      if (!known) {
        const month = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
        if ((await tx.bioName.count({ where: { pageId: page.id, createdAt: { gt: month } } })) >= NAMES_PER_MONTH) {
          return { error: "You can change the name three times in 30 days. You can always go back to one you had." };
        }
        await tx.bioName.create({ data: { shape, name, pageId: page.id } });
      } else await tx.bioName.update({ where: { shape }, data: { name } });
      await tx.bioPage.update({ where: { id: page.id }, data: { name } });
      return { ok: true, message: "Name changed. The old address leads to the new one.", pageId: page.id };
    });
    const { pageId, ...state } = reply;
    if (pageId) {
      const cleared = await refreshPages({ pageId });
      revalidatePath("/dashboard/bio");
      if (!cleared) return now({ ...state, message: SLOW });
    }
    return now(state);
  } catch (error) {
    // Two people wanted the same name at the same moment, or two tabs made the first page.
    if (isDuplicate(error)) return now({ error: NAME_TAKEN });
    await reportError("Bio name", error);
    return now({ message: OFFLINE });
  }
}

const input = z.object({
  version: z.int().positive(),
  title: z.string().max(PAGE_TITLE_MAX * 2),
  about: z.string().max(ABOUT_MAX * 2),
  showCounts: z.boolean(),
  published: z.boolean(),
  items: z.array(z.object({ id: z.uuid(), title: z.string().max(ITEM_TITLE_MAX * 2), hidden: z.boolean() })).max(ITEMS_MAX),
});
export type PageInput = z.infer<typeof input>;

/** Saves the whole page at once, so the order of the links can never be half changed. */
export async function savePage(sent: PageInput): Promise<SaveReply> {
  const userId = await requireUserId();
  const now = (ok: boolean, message: string, version?: number): SaveReply => ({ ok, message, version, at: Date.now() });
  const parsed = input.safeParse(sent);
  if (!parsed.success) return now(false, `Use up to ${ITEMS_MAX} links and shorter texts.`);
  const { version, showCounts, published } = parsed.data;
  const title = cleanText(parsed.data.title);
  const about = cleanText(parsed.data.about);
  const items = parsed.data.items.map((item) => ({ ...item, title: cleanText(item.title) }));
  if (title.length > PAGE_TITLE_MAX) return now(false, `Use ${PAGE_TITLE_MAX} characters or fewer for your name.`);
  if (about.length > ABOUT_MAX) return now(false, `Use ${ABOUT_MAX} characters or fewer for the text about you.`);
  if (items.some((item) => !item.title)) return now(false, "Give every link a title.");
  if (items.some((item) => item.title.length > ITEM_TITLE_MAX)) return now(false, `Use ${ITEM_TITLE_MAX} characters or fewer for each title.`);
  const ids = items.map(({ id }) => id);
  if (new Set(ids).size !== ids.length) return now(false, "A link can be on the page only once.");

  try {
    const refused = await refusal(userId);
    if (refused) return now(false, refused);
    const result = await db().$transaction(async (tx) => {
      const [page] = await tx.$queryRaw<
        { id: string; version: number; title: string | null; about: string | null; showCounts: boolean; publishedAt: Date | null; blockedAt: Date | null }[]
      >`SELECT "id", "version", "title", "about", "showCounts", "publishedAt", "blockedAt" FROM "BioPage" WHERE "ownerId" = ${userId} FOR UPDATE`;
      if (!page) return "Choose a name for your page first.";
      if (page.blockedAt) return BLOCKED_PAGE;
      if (page.version !== version) {
        // The same change sent twice is not a conflict: its first answer may have been lost.
        const stored = await tx.bioItem.findMany({
          where: { pageId: page.id, removedAt: null, link: { deletedAt: null } },
          orderBy: [{ position: "asc" }, { id: "asc" }],
          select: { linkId: true, title: true, hiddenAt: true },
        });
        const before = [page.title ?? "", page.about ?? "", page.showCounts, page.publishedAt !== null, stored.map((row) => [row.linkId, row.title, row.hiddenAt !== null])];
        const wanted = [title, about, showCounts, published, items.map((item) => [item.id, item.title, item.hidden])];
        return JSON.stringify(before) === JSON.stringify(wanted) ? { id: page.id, version: page.version } : OTHER_TAB;
      }
      const own = await tx.link.count({ where: { id: { in: ids }, ownerId: userId, deletedAt: null } });
      if (own !== ids.length) return "One of these links was deleted. Reload the page, then try again.";

      const at = new Date();
      await tx.bioItem.updateMany({ where: { pageId: page.id, removedAt: null, linkId: { notIn: ids } }, data: { removedAt: at } });
      if (items.length > 0) {
        // One statement for all links. A link that was taken off before comes back as the same row.
        await tx.$executeRaw`
          INSERT INTO "BioItem" ("id", "pageId", "linkId", "title", "position", "hiddenAt")
          SELECT gen_random_uuid(), ${page.id}::uuid, t."id", t."title", t."position" - 1, CASE WHEN t."hidden" THEN ${at}::timestamptz END
          FROM unnest(${ids}::uuid[], ${items.map((item) => item.title)}::text[], ${items.map((item) => item.hidden)}::boolean[])
            WITH ORDINALITY AS t("id", "title", "hidden", "position")
          ON CONFLICT ("pageId", "linkId") DO UPDATE SET "title" = excluded."title", "position" = excluded."position", "removedAt" = NULL,
            "hiddenAt" = CASE WHEN excluded."hiddenAt" IS NULL THEN NULL ELSE coalesce("BioItem"."hiddenAt", excluded."hiddenAt") END`;
      }
      const saved = await tx.bioPage.update({
        where: { id: page.id },
        data: {
          title: title || null,
          about: about || null,
          showCounts,
          publishedAt: published ? (page.publishedAt ?? at) : null,
          version: { increment: 1 },
        },
        select: { id: true, version: true },
      });
      return saved;
    });
    if (typeof result === "string") return now(false, result);
    const cleared = await refreshPages({ pageId: result.id }, !published);
    revalidatePath("/dashboard/bio");
    return now(true, cleared ? "Saved." : SLOW, result.version);
  } catch (error) {
    await reportError("Save bio page", error);
    return now(false, OFFLINE);
  }
}

/** The photo stays stored, and nobody can open it any more. */
export async function removePhoto(): Promise<SaveReply> {
  const userId = await requireUserId();
  try {
    const refused = await refusal(userId);
    if (refused) return { ok: false, message: refused };
    const { count } = await db().bioPage.updateMany({ where: { ownerId: userId, blockedAt: null }, data: { photoId: null } });
    if (count === 0) return { ok: false, message: BLOCKED_PAGE };
    const cleared = await refreshPages({ ownerId: userId });
    revalidatePath("/dashboard/bio");
    return { ok: true, message: cleared ? "Photo removed." : SLOW };
  } catch (error) {
    await reportError("Remove bio photo", error);
    return { ok: false, message: OFFLINE };
  }
}

/** Links to choose from: the newest, or those that match the words. */
export async function findChoices(query: string): Promise<{ links: Choice[]; found: number }> {
  const userId = await requireUserId();
  const q = typeof query === "string" ? query.slice(0, 200) : "";
  const { links, found } = await linksPage(userId, { ...everything, q });
  return { links: links.map(toChoice), found };
}

/** One own link, after a form made it. */
export async function getChoice(id: string): Promise<Choice | null> {
  const userId = await requireUserId();
  const link = typeof id === "string" && isLinkId(id) ? await getOwnLink(userId, id) : null;
  return link && toChoice(toItem(link, new Date()));
}
