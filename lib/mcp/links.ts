import "server-only";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import type { Prisma } from "@/lib/generated/prisma/client";
import { linkIdByCode } from "@/lib/links/by-code";
import type { OwnLink } from "@/lib/links/change";
import { getOwnLink } from "@/lib/links/queries";
import { shortUrl } from "@/lib/links/short-url";
import { linkState, type LinkState } from "@/lib/links/state";
import { codeFrom } from "@/lib/reports/reasons";

/** Reading links for AI assistants. Every query names the owner, which comes from the API key. */

const plain = {
  id: true,
  code: true,
  destination: true,
  disabledAt: true,
  blockedAt: true,
  expiresAt: true,
  clickLimit: true,
  passwordHash: true,
  tags: true,
  totalClicks: true,
  createdAt: true,
  campaignId: true,
} satisfies Prisma.LinkSelect;

const select = {
  ...plain,
  owner: { select: { blockedAt: true, deletedAt: true } },
  image: { select: { title: true } },
} satisfies Prisma.LinkSelect;

export type Row = Prisma.LinkGetPayload<{ select: typeof select }>;

const statusNames: Record<LinkState, string> = {
  on: "on",
  off: "off",
  expired: "expired",
  full: "click limit reached",
  blocked: "disabled by TapTrail",
};

/** What an assistant gets to see. Fields that say nothing are left out, to keep answers small. */
export function toView(row: Row, now = new Date()) {
  return {
    name: row.code,
    short_url: shortUrl(row.code),
    destination: row.destination,
    status: statusNames[linkState(row, now)],
    clicks: row.totalClicks,
    created: `${row.createdAt.toISOString().slice(0, 16)}Z`,
    ...(row.expiresAt && { expires: row.expiresAt.toISOString() }),
    ...(row.clickLimit !== null && { click_limit: row.clickLimit }),
    ...(row.passwordHash !== null && { has_password: true }),
    ...(row.tags.length > 0 && { tags: row.tags }),
    ...(row.image?.title && { image_title: row.image.title }),
  };
}

/**
 * Links of this owner to the same address, newest first and with deleted ones.
 * One query: the gate has just checked the account, and an image link leads to
 * TapTrail itself, which nobody can shorten.
 */
export async function linksTo(ownerId: string, destination: string) {
  const rows = await db().link.findMany({
    where: { ownerId, destination },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 20,
    select: { ...plain, deletedAt: true, requestKey: true },
  });
  return rows.map((row) => ({ ...row, owner: { blockedAt: null, deletedAt: null }, image: null }));
}

/** The code in "portfolio" or in "https://…/portfolio". */
export const codeOf = (input: string) => codeFrom(input, env().NEXT_PUBLIC_APP_URL);

/** Null for a link that does not exist and for one of somebody else: an assistant cannot tell them apart. */
export async function ownByName(ownerId: string, input: string): Promise<OwnLink | null> {
  const code = codeOf(input);
  const id = code && (await linkIdByCode(code));
  return id ? getOwnLink(ownerId, id) : null;
}

const FOUND_MAX = 10;
const WORDS_MAX = 6;
/** In LIKE these have a meaning of their own. */
const literal = (word: string) => word.replace(/[\\%_]/g, "\\$&");

/** Links where every word appears in the name, the address, the tags or the title of the image. */
export async function searchOwn(ownerId: string, query: string) {
  const words = (codeOf(query) ?? query).split(/\s+/).filter(Boolean).slice(0, WORDS_MAX);
  const rows = await db().link.findMany({
    where: {
      ownerId,
      deletedAt: null,
      AND: words.map((word) => {
        const part = { contains: literal(word), mode: "insensitive" as const };
        return { OR: [{ code: part }, { destination: part }, { tags: { has: word.toLowerCase() } }, { image: { title: part } }] };
      }),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: FOUND_MAX + 1,
    select,
  });
  const exact = rows.filter((row) => row.code.toLowerCase() === query.trim().toLowerCase());
  const clear = exact.length === 1 || rows.length === 1;
  return {
    match: rows.length === 0 ? ("none" as const) : clear ? ("one" as const) : ("several" as const),
    // The one with exactly this name first: that is the clear match.
    rows: [...exact, ...rows.filter((row) => !exact.includes(row))].slice(0, FOUND_MAX),
    more: rows.length > FOUND_MAX,
  };
}

/** Where a page ended. Links made since then cannot shift the next page. */
const toCursor = (row: Row) => Buffer.from(`${row.createdAt.getTime()}.${row.id}`).toString("base64url");
function fromCursor(cursor: string): { createdAt: Date; id: string } | null {
  const [, time, id] = /^(\d{12,14})\.([0-9a-f-]{36})$/.exec(Buffer.from(cursor, "base64url").toString()) ?? [];
  return time ? { createdAt: new Date(Number(time)), id } : null;
}

/** Null when the cursor is not one of ours. */
export async function listOwn(ownerId: string, limit: number, cursor?: string, only: Prisma.LinkWhereInput = {}) {
  const after = cursor ? fromCursor(cursor) : undefined;
  if (after === null) return null;
  const rows = await db().link.findMany({
    where: {
      ...only,
      ownerId,
      deletedAt: null,
      ...(after && {
        createdAt: { lte: after.createdAt },
        NOT: { createdAt: after.createdAt, id: { gte: after.id } },
      }),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    select,
  });
  const page = rows.slice(0, limit);
  return { rows: page, next: rows.length > limit ? toCursor(page[page.length - 1]) : null };
}

/** Which of these names nobody has. */
export async function freeOf(names: string[]): Promise<string[]> {
  const taken = await db().$queryRaw<{ code: string }[]>`
    SELECT lower("code") AS "code" FROM "Link" WHERE lower("code") = ANY(${names})`;
  const used = new Set(taken.map(({ code }) => code));
  return names.filter((name) => !used.has(name));
}
