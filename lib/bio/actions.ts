"use server";

import { revalidatePath } from "next/cache";
import { requireUserId } from "@/lib/auth";
import { refreshPages } from "@/lib/bio/cache";
import { CARDS_MAX, GALLERY_MIN, keepLinks, linkItems, pictureIds, withPictures, type Design } from "@/lib/bio/design";
import { designSchema } from "@/lib/bio/design-schema";
import { ITEMS_MAX, NAMES_PER_MONTH } from "@/lib/bio/limits";
import { checkName, NAME_TAKEN, nameIdeas, shapeOf } from "@/lib/bio/names";
import { currentDesigns, designFields, editorLinks, sameDesign, toChoice, type Choice, type EditorLink } from "@/lib/bio/queries";
import { db } from "@/lib/db";
import { reportError } from "@/lib/errors";
import { Prisma } from "@/lib/generated/prisma/client";
import { OFFLINE, TOO_FAST, touchUser } from "@/lib/links/create";
import { everything } from "@/lib/links/list";
import { getOwnLink, isLinkId, linksPage, toItem } from "@/lib/links/queries";
import { isPaused, PAUSED } from "@/lib/security/pauses";
import { allowed } from "@/lib/security/rate-limit";

export type NameState = { ok?: boolean; message?: string; error?: string; at?: number };

const SLOW = "Saved. The page may show the old version for up to ten minutes.";
const BLOCKED_PAGE = "TapTrail disabled this page, so it cannot be changed.";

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

const GONE = "Choose a name for your page first.";
const UNREADABLE = `This page cannot be saved. It holds up to ${CARDS_MAX} cards and ${ITEMS_MAX} different links.`;

export type DraftReply = {
  ok: boolean;
  message?: string;
  /** Of the draft as it is saved now. */
  version?: number;
  /** Another tab or device saved this meanwhile. Nothing was overwritten. */
  newer?: { version: number; design: Design; links: Record<string, EditorLink> };
  /** The card to look at. */
  card?: string;
};

type Stored = { pageId: string; blocked: boolean; published: boolean; version: number; draft: Design; live: Design; design: Design; own: Set<string> };

/** Locks the page, and reads what is stored next to what was sent. Links and pictures of other people are taken out. */
async function open(tx: Prisma.TransactionClient, userId: string, sent: Design): Promise<Stored | null> {
  await tx.$queryRaw`SELECT 1 FROM "BioPage" WHERE "ownerId" = ${userId} FOR UPDATE`;
  const page = await tx.bioPage.findUnique({ where: { ownerId: userId }, select: { ...designFields, id: true, publishedAt: true, blockedAt: true } });
  if (!page) return null;
  const [links, photos] = await Promise.all([
    tx.link.findMany({ where: { id: { in: linkItems(sent).map(({ linkId }) => linkId) }, ownerId: userId }, select: { id: true, deletedAt: true } }),
    tx.bioPhoto.findMany({ where: { id: { in: pictureIds(sent) }, pageId: page.id, erasedAt: null }, select: { id: true } }),
  ]);
  const known = new Set(links.map(({ id }) => id));
  const design = withPictures({ ...sent, cards: keepLinks(sent.cards, (linkId) => known.has(linkId)) }, new Set(photos.map(({ id }) => id)));
  return {
    pageId: page.id,
    blocked: page.blockedAt !== null,
    published: page.publishedAt !== null,
    version: page.design?.draftVersion ?? 0,
    ...currentDesigns(page),
    design,
    own: new Set(links.filter((link) => !link.deletedAt).map(({ id }) => id)),
  };
}

/** Saves what the owner is working on. Visitors see nothing of it. */
export async function saveDraft(version: number, sent: Design): Promise<DraftReply> {
  const userId = await requireUserId();
  const parsed = designSchema.safeParse(sent);
  if (!parsed.success || !Number.isInteger(version)) return { ok: false, message: UNREADABLE };
  try {
    if (!(await allowed("draft", userId))) return { ok: false, message: "You are changing things faster than TapTrail can save them. Wait a moment." };
    if (await isPaused("bioPages")) return { ok: false, message: PAUSED.bioPages };
    const reply = await db().$transaction(async (tx): Promise<DraftReply> => {
      const page = await open(tx, userId, parsed.data);
      if (!page) return { ok: false, message: GONE };
      if (page.blocked) return { ok: false, message: BLOCKED_PAGE };
      // The same draft sent twice is not a conflict: its first answer may have been lost.
      if (sameDesign(page.design, page.draft) && page.version > 0) return { ok: true, version: page.version };
      if (page.version !== version) return { ok: false, newer: { version: page.version, design: page.draft, links: {} } };
      const { version: pageVersion } = await tx.bioPage.findUniqueOrThrow({ where: { id: page.pageId }, select: { version: true } });
      // `live` is written along, so a page that an older version of the app saved last is settled now.
      const rest = { draft: page.design, draftVersion: version + 1, draftAt: new Date(), live: page.live, liveVersion: pageVersion };
      await tx.bioDesign.upsert({ where: { pageId: page.pageId }, create: { pageId: page.pageId, ...rest }, update: rest });
      return { ok: true, version: version + 1 };
    });
    return withLinks(userId, reply);
  } catch (error) {
    // Two tabs saved the very first draft at once.
    if (isDuplicate(error)) return { ok: false, message: "Another tab saved this page at the same moment. Try again." };
    await reportError("Save bio draft", error);
    return { ok: false, message: OFFLINE };
  }
}

const withLinks = async (userId: string, reply: DraftReply): Promise<DraftReply> =>
  reply.newer ? { ...reply, newer: { ...reply.newer, links: await editorLinks(userId, linkItems(reply.newer.design).map(({ linkId }) => linkId)) } } : reply;

/** What is missing before visitors may see it, or null. */
function unfinished(design: Design): DraftReply | null {
  for (const card of design.cards) {
    if (card.hidden) continue;
    const named = (one: { linkId: string | null; caption: string; alt: string }) => !one.linkId || one.caption || one.alt;
    const missing =
      card.from && card.until && Date.parse(card.from) >= Date.parse(card.until) ? "This card ends before it starts. Change one of its two dates."
      : card.kind === "gallery" ? (card.pictures.length < GALLERY_MIN ? "Add at least two pictures to this gallery, or remove it." : !card.pictures.every(named) && "Give every picture with a link a title, or say what it shows, so that everyone knows where it leads.")
      : card.kind === "text" ? !card.text && "Write something on this card, or remove it."
      : card.kind === "image" ? (!card.image ? "Choose a picture for this card, or remove it." : !named(card) && "Give this picture a title, or say what it shows, so that everyone knows where it leads.")
      : !card.title && (card.kind === "heading" ? "Write the heading, or remove it." : "Give every link a title.");
    if (missing) return { ok: false, message: missing, card: card.id };
  }
  return null;
}

/** Saves the draft and shows it to visitors, all at once. */
export async function publishPage(version: number, sent: Design): Promise<DraftReply> {
  const userId = await requireUserId();
  const parsed = designSchema.safeParse(sent);
  if (!parsed.success || !Number.isInteger(version)) return { ok: false, message: UNREADABLE };
  const missing = unfinished(parsed.data);
  if (missing) return missing;
  try {
    const refused = await refusal(userId);
    if (refused) return { ok: false, message: refused };
    const reply = await db().$transaction(async (tx): Promise<DraftReply & { pageId?: string }> => {
      const page = await open(tx, userId, parsed.data);
      if (!page) return { ok: false, message: GONE };
      if (page.blocked) return { ok: false, message: BLOCKED_PAGE };
      const { pageId, design } = page;
      if (page.version !== version) {
        if (page.published && sameDesign(design, page.live)) return { ok: true, version: page.version, pageId };
        if (!sameDesign(design, page.draft)) return { ok: false, newer: { version: page.version, design: page.draft, links: {} } };
      }
      // A deleted link stays in the draft, where its card says so. Visitors do not get it.
      const items = linkItems(design).filter(({ linkId }) => page.own.has(linkId));
      const at = new Date();
      await tx.bioItem.updateMany({ where: { pageId, removedAt: null, linkId: { notIn: items.map(({ linkId }) => linkId) } }, data: { removedAt: at } });
      if (items.length > 0) {
        // One statement for all links. A link that was taken off before comes back as the same row.
        await tx.$executeRaw`
          INSERT INTO "BioItem" ("id", "pageId", "linkId", "title", "position", "hiddenAt")
          SELECT gen_random_uuid(), ${pageId}::uuid, t."id", t."title", t."position" - 1, CASE WHEN t."hidden" THEN ${at}::timestamptz END
          FROM unnest(${items.map(({ linkId }) => linkId)}::uuid[], ${items.map(({ title }) => title)}::text[], ${items.map(({ hidden }) => hidden)}::boolean[])
            WITH ORDINALITY AS t("id", "title", "hidden", "position")
          ON CONFLICT ("pageId", "linkId") DO UPDATE SET "title" = excluded."title", "position" = excluded."position", "removedAt" = NULL,
            "hiddenAt" = CASE WHEN excluded."hiddenAt" IS NULL THEN NULL ELSE coalesce("BioItem"."hiddenAt", excluded."hiddenAt") END`;
      }
      const { publishedAt } = await tx.bioPage.findUniqueOrThrow({ where: { id: pageId }, select: { publishedAt: true } });
      // The plain copy that older versions of the app read.
      const saved = await tx.bioPage.update({
        where: { id: pageId },
        data: {
          title: design.title || null,
          about: design.about || null,
          photoId: design.photo,
          showCounts: design.showCounts,
          publishedAt: publishedAt ?? at,
          version: { increment: 1 },
        },
        select: { version: true },
      });
      const rest = { draft: design, draftVersion: page.version + 1, draftAt: at, live: design, liveAt: at, liveVersion: saved.version };
      await tx.bioDesign.upsert({ where: { pageId }, create: { pageId, ...rest }, update: rest });
      return { ok: true, version: page.version + 1, pageId };
    });
    const { pageId, ...rest } = reply;
    if (!pageId) return withLinks(userId, rest);
    const cleared = await refreshPages({ pageId });
    return { ...rest, message: cleared ? undefined : SLOW };
  } catch (error) {
    await reportError("Publish bio page", error);
    return { ok: false, message: OFFLINE };
  }
}

/** Nobody can open the page any more. The draft and everything on it stay. */
export async function takeOffline(): Promise<DraftReply> {
  const userId = await requireUserId();
  try {
    const refused = await refusal(userId);
    if (refused) return { ok: false, message: refused };
    await db().bioPage.updateMany({ where: { ownerId: userId, blockedAt: null }, data: { publishedAt: null } });
    const cleared = await refreshPages({ ownerId: userId }, true);
    return { ok: true, message: cleared ? "Your page is offline." : SLOW };
  } catch (error) {
    await reportError("Take bio page offline", error);
    return { ok: false, message: OFFLINE };
  }
}

/** The design that visitors see, to go back to. The editor puts it in the draft, so it can be undone. */
export async function publicDesign(): Promise<{ design?: Design; links?: Record<string, EditorLink>; message?: string }> {
  const userId = await requireUserId();
  try {
    const page = await db().bioPage.findUnique({ where: { ownerId: userId }, select: designFields });
    if (!page) return { message: GONE };
    const { live } = currentDesigns(page);
    return { design: live, links: await editorLinks(userId, linkItems(live).map(({ linkId }) => linkId)) };
  } catch (error) {
    await reportError("Read public bio page", error);
    return { message: OFFLINE };
  }
}

export type NameCheck = { free: boolean; message: string; /** Free names that are like it. */ others: string[] };

/** While someone types. Only claimName() decides, so two people can never get the same name. */
export async function checkNameFree(typed: string): Promise<NameCheck> {
  const userId = await requireUserId();
  const text = typeof typed === "string" ? typed.slice(0, 100) : "";
  try {
    if (!(await allowed("draft", userId))) return { free: false, message: TOO_FAST, others: [] };
    const checked = checkName(text);
    const ideas = nameIdeas(checked.ok ? checked.value : text);
    const names = [...(checked.ok ? [checked.value] : []), ...ideas];
    const taken = await db().bioName.findMany({
      where: { shape: { in: names.map(shapeOf) }, page: { ownerId: { not: userId } } },
      select: { shape: true },
    });
    const gone = new Set(taken.map(({ shape }) => shape));
    const others = ideas.filter((name) => !gone.has(shapeOf(name))).slice(0, 3);
    if (!checked.ok) return { free: false, message: checked.error, others };
    return gone.has(shapeOf(checked.value)) ? { free: false, message: NAME_TAKEN, others } : { free: true, message: "This name is free.", others: [] };
  } catch (error) {
    await reportError("Check bio name", error);
    return { free: false, message: OFFLINE, others: [] };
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
