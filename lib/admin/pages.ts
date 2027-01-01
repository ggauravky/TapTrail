import "server-only";
import { io } from "next/cache";
import { findPeople, matching } from "@/lib/admin/people";
import { PAGE } from "@/lib/admin/queries";
import { pictureIds, type Design } from "@/lib/bio/design";
import { readDesign } from "@/lib/bio/design-schema";
import { shapeOf } from "@/lib/bio/names";
import { db } from "@/lib/db";
import type { Prisma } from "@/lib/generated/prisma/client";
import { isLinkId } from "@/lib/links/queries";

const fields = {
  id: true, name: true, title: true, about: true, publishedAt: true, blockedAt: true, createdAt: true,
  photo: { select: { id: true, erasedAt: true } },
  owner: { select: { id: true, blockedAt: true, deletedAt: true } },
  design: { select: { draft: true, live: true } },
  photos: { where: { erasedAt: null }, select: { id: true } },
  names: { select: { name: true }, orderBy: { createdAt: "asc" } },
  items: {
    where: { removedAt: null, link: { deletedAt: null } },
    orderBy: [{ position: "asc" }, { id: "asc" }],
    select: { title: true, hiddenAt: true, link: { select: { code: true, destination: true } } },
  },
} satisfies Prisma.BioPageSelect;

export type AdminPage = {
  id: string;
  name: string;
  title: string | null;
  about: string | null;
  /** Names it had before. */
  earlier: string[];
  photo: string | null;
  /** Headings, texts and second lines of its cards. */
  texts: string[];
  /** Pictures on its cards, also in the draft. */
  pictures: string[];
  state: "online" | "offline" | "blocked" | "owner-blocked" | "owner-deleted";
  blocked: boolean;
  owner: { id: string; email: string };
  created: string;
  items: { title: string; code: string; destination: string; hidden: boolean }[];
};

type Row = Prisma.BioPageGetPayload<{ select: typeof fields }>;

const words = (design: Design) =>
  design.cards.flatMap((card) => (card.kind === "heading" ? card.title : card.kind === "text" ? card.text : card.kind === "image" ? [card.caption, card.alt] : card.kind === "gallery" ? card.pictures.flatMap(({ caption, alt }) => [caption, alt]) : "note" in card ? card.note : "")).filter(Boolean);

function toPage(row: Row, email: string | undefined): AdminPage {
  const designs = [row.design?.live, row.design?.draft].flatMap((stored) => readDesign(stored) ?? []);
  const kept = new Set(row.photos.map(({ id }) => id));
  const pictures = [...new Set(designs.flatMap(pictureIds))].filter((id) => kept.has(id) && id !== row.photo?.id);
  return {
    id: row.id,
    name: row.name,
    title: row.title,
    about: row.about,
    earlier: row.names.map(({ name }) => name).filter((name) => name !== row.name),
    photo: row.photo && !row.photo.erasedAt ? row.photo.id : null,
    texts: [...new Set(designs.flatMap(words))],
    pictures,
    state: row.owner.deletedAt ? "owner-deleted" : row.owner.blockedAt ? "owner-blocked" : row.blockedAt ? "blocked" : row.publishedAt ? "online" : "offline",
    blocked: row.blockedAt !== null,
    owner: { id: row.owner.id, email: email ?? "Deleted account" },
    created: row.createdAt.toISOString(),
    items: row.items.map(({ title, hiddenAt, link }) => ({ title, code: link.code, destination: link.destination, hidden: hiddenAt !== null })),
  };
}

async function toPages(rows: Row[]): Promise<AdminPage[]> {
  const people = await findPeople(rows.map((row) => row.owner.id));
  return rows.map((row) => toPage(row, people.get(row.owner.id)?.email));
}

export async function searchPages(query: string, only: "all" | "online" | "blocked", owner: string, before: string) {
  await io();
  const text = query.trim().slice(0, 200).replace(/^@/, "");
  const where: Prisma.BioPageWhereInput[] = [];
  if (text.includes("@")) {
    const found = await db().authUser.findMany({ where: matching(text), take: 100, select: { id: true } });
    where.push({ ownerId: { in: found.map((user) => user.id) } });
  } else if (text) {
    // A name by how it looks, so a search also finds its lookalikes and its earlier names.
    const shape = shapeOf(text);
    where.push({ OR: [...(shape ? [{ names: { some: { shape: { contains: shape } } } }] : []), { title: { contains: text, mode: "insensitive" } }] });
  }
  if (owner) where.push({ ownerId: owner });
  if (only === "online") where.push({ publishedAt: { not: null }, blockedAt: null, owner: { blockedAt: null, deletedAt: null } });
  if (only === "blocked") where.push({ blockedAt: { not: null } });
  if (isLinkId(before)) where.push({ id: { lt: before } });
  const [rows, total] = await Promise.all([
    db().bioPage.findMany({ where: { AND: where }, orderBy: { id: "desc" }, take: PAGE + 1, select: fields }),
    db().bioPage.count(),
  ]);
  return { total, pages: await toPages(rows.slice(0, PAGE)), next: rows.length > PAGE ? rows[PAGE - 1].id : null };
}

/** Waiting reports, one entry per page, the longest waiting first. */
export async function openPageReports() {
  await io();
  const rows = await db().pageReport.findMany({
    where: { closedAt: null },
    orderBy: { id: "asc" },
    take: 200,
    select: { id: true, reason: true, details: true, createdAt: true, page: { select: fields } },
  });
  const pages = new Map((await toPages([...new Map(rows.map(({ page }) => [page.id, page])).values()])).map((page) => [page.id, page]));
  return [...pages.values()].map((page) => ({
    page,
    reports: rows.filter((row) => row.page.id === page.id).map(({ id, reason, details, createdAt }) => ({ id, reason, details, createdAt })),
  }));
}
