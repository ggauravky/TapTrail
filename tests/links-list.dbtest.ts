import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const who = vi.hoisted(() => ({ id: "" }));
const closed = vi.hoisted((): string[] => []);
vi.mock("next/cache", () => ({ io: async () => {}, revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({ redirect: () => {}, unstable_rethrow: () => {} }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/server", () => ({ after: () => {} }));
vi.mock("@/lib/auth", () => ({ requireUserId: async () => who.id }));
vi.mock("@/lib/security/rate-limit", async (load) => ({
  ...(await load<typeof import("@/lib/security/rate-limit")>()),
  allowed: async () => true,
}));
vi.mock("@/lib/links/cache", async (load) => ({
  ...(await load<typeof import("@/lib/links/cache")>()),
  updateCache: async (codes: string[]) => {
    closed.push(...codes);
    return true;
  },
}));

import { db } from "@/lib/db";
import { deleteLinks, linksForCodes, turnOffLinks } from "@/lib/links/actions";
import { everything, type ListView } from "@/lib/links/list";
import { countLinks, linksPage, newestLinks } from "@/lib/links/queries";
import { linkState } from "@/lib/links/state";

const tag = Math.random().toString(36).slice(2, 10);
const OWNER = `test_list_owner_${tag}`;
const OTHER = `test_list_other_${tag}`;
const COUNT = 47;
const code = (index: number, prefix = "l") => `${prefix}${tag}${String(index).padStart(2, "0")}`;
const view = (change: Partial<ListView> = {}): ListView => ({ ...everything, ...change });
const codes = async (change: Partial<ListView>) => (await linksPage(OWNER, view(change))).links.map((link) => link.code);
const clean = () => db().user.deleteMany({ where: { id: { in: [OWNER, OTHER] } } });

/** 47 links: 0 is the oldest. Some are off, blocked, expired, full, tagged, or a picture. */
async function fill() {
  await db().link.deleteMany({ where: { ownerId: { in: [OWNER, OTHER] } } });
  const start = Date.now() - 1_000_000;
  const past = new Date(start);
  await db().link.createMany({
    data: Array.from({ length: COUNT }, (_, index) => ({
      ownerId: OWNER,
      code: code(index),
      destination: `https://example.com/page-${index}?d=100%25`,
      host: "example.com",
      createdAt: new Date(start + index * 1000),
      totalClicks: index === 5 ? 900 : index === 40 ? 800 : 0,
      tags: index % 10 === 0 ? ["Zehn", "It's"] : index === 7 ? ["seven"] : [],
      disabledAt: index === 1 ? past : null,
      blockedAt: index === 2 ? past : null,
      expiresAt: index === 3 ? past : index === 4 ? new Date(Date.now() + 9e7) : null,
      clickLimit: index === 5 ? 900 : index === 40 ? 801 : null,
    })),
  });
  await db().link.createMany({
    data: [
      { ownerId: OTHER, code: code(1, "o"), destination: "https://example.com/page-1", host: "example.com", tags: ["secret"] },
      { ownerId: OWNER, code: code(1, "d"), destination: "https://example.com/gone", host: "example.com", tags: ["gone"], deletedAt: past, disabledAt: past },
    ],
  });
}

beforeAll(async () => {
  await clean();
  await db().user.createMany({ data: [{ id: OWNER }, { id: OTHER }] });
  await fill();
});
beforeEach(() => {
  who.id = OWNER;
  closed.length = 0;
});
afterAll(async () => {
  await db().link.deleteMany({ where: { ownerId: { in: [OWNER, OTHER] } } });
  await clean();
});

describe("one page of the list", () => {
  it("holds 20 links, and every link is on exactly one page", async () => {
    const pages = await Promise.all([1, 2, 3].map((page) => linksPage(OWNER, view({ page }))));
    expect(pages.map((page) => page.links.length)).toEqual([20, 20, 7]);
    expect(pages[0]).toMatchObject({ found: COUNT, page: 1, pages: 3 });
    const all = pages.flatMap((page) => page.links.map((link) => link.code));
    expect(all).toEqual(Array.from({ length: COUNT }, (_, index) => code(COUNT - 1 - index)));
    expect(await countLinks(OWNER)).toBe(COUNT);
    expect((await newestLinks(OWNER, 6)).map((link) => link.code)).toEqual(all.slice(0, 6));
  });

  it("shows the last page when the asked one is gone", async () => {
    expect(await linksPage(OWNER, view({ page: 99 }))).toMatchObject({ page: 3, pages: 3, found: COUNT });
    expect(await linksPage(OWNER, view({ q: "nothing-like-this", page: 9 }))).toMatchObject({ page: 1, pages: 1, found: 0, links: [] });
  });

  it("sorts by clicks across all pages", async () => {
    expect((await codes({ sort: "clicks" })).slice(0, 3)).toEqual([code(5), code(40), code(46)]);
  });

  it("lists the tags of all links, but not of deleted or foreign ones", async () => {
    expect((await linksPage(OWNER, view({ q: code(46) }))).tags).toEqual(["It's", "seven", "Zehn"]);
  });
});

describe("search and filters", () => {
  it("find links that are not on the first page", async () => {
    expect(await codes({ q: code(0) })).toEqual([code(0)]);
    expect(await codes({ q: "PAGE-13" })).toEqual([code(13)]);
    expect(await codes({ q: "seven" })).toEqual([code(7)]);
    expect(await codes({ q: `zehn ${code(20)}` })).toEqual([code(20)]);
  });

  it("take signs literally and never as a pattern or as SQL", async () => {
    expect((await linksPage(OWNER, view({ q: "%" }))).found).toBe(COUNT);
    for (const q of ["page_1", "p%1", "' OR 1=1 --", "\\", "\"; DROP TABLE x", "https://"]) expect(await codes({ q })).toEqual([]);
    expect((await linksPage(OWNER, view({ tag: "It's" }))).found).toBe(5);
    expect((await linksPage(OWNER, view({ tag: "it's" }))).found).toBe(0);
  });

  it("agree with linkState about what is on", async () => {
    const rows = await db().link.findMany({ where: { ownerId: OWNER, deletedAt: null }, include: { owner: true } });
    const on = rows.filter((row) => linkState(row, new Date()) === "on").length;
    expect(on).toBe(COUNT - 4);
    expect((await linksPage(OWNER, view({ show: "on" }))).found).toBe(on);
    const off = await linksPage(OWNER, view({ show: "off" }));
    expect(off.links.map((link) => link.state)).toEqual(["full", "expired", "blocked", "off"]);
  });

  it("never show links of someone else", async () => {
    expect(await codes({ q: code(1, "o") })).toEqual([]);
    expect(await codes({ tag: "secret" })).toEqual([]);
  });

  it("give the names of all matching links for QR codes", async () => {
    const reply = await linksForCodes(view({ tag: "Zehn", page: 3 }));
    expect(reply.links?.map((link) => link.code)).toEqual([40, 30, 20, 10, 0].map((index) => code(index)));
    expect(reply.links?.[0].url).toContain(code(40));
  });
});

describe("actions on everything that matches", () => {
  beforeEach(fill);

  it("turn off matching links on every page, and nothing else", async () => {
    const reply = await turnOffLinks(view({ show: "on" }), COUNT - 4);
    expect(reply).toMatchObject({ ok: true, message: "43 links turned off." });
    expect(closed).toHaveLength(43);
    expect((await linksPage(OWNER, view({ show: "on" }))).found).toBe(0);
    expect(await db().link.count({ where: { ownerId: OTHER, disabledAt: null } })).toBe(1);
  });

  it("do nothing when the number is not what the person saw", async () => {
    for (const count of [undefined, 4, 6, "5" as never]) {
      const reply = await deleteLinks(view({ tag: "Zehn" }), count, "delete 5");
      expect(reply.ok).toBeUndefined();
      expect(reply.message).toContain("5 links now. Nothing was done.");
    }
    expect(await countLinks(OWNER)).toBe(COUNT);
    expect(closed).toEqual([]);
  });

  it("need the typed words before more than one page is deleted", async () => {
    for (const typed of [undefined, "", "delete", "delete 46"]) {
      expect(await deleteLinks(view(), COUNT, typed)).toMatchObject({ message: "To delete 47 links, type “delete 47”." });
    }
    const ids = (await newestLinks(OWNER, 21)).map((link) => link.id);
    expect((await deleteLinks(ids)).ok).toBeUndefined();
    expect(await countLinks(OWNER)).toBe(COUNT);

    expect(await deleteLinks(ids, 21, "Delete 21")).toMatchObject({ ok: true, message: "21 links deleted." });
    expect(await deleteLinks(view(), 26, "delete 26")).toMatchObject({ ok: true, message: "26 links deleted." });
    expect(await countLinks(OWNER)).toBe(0);
    // Deleted means hidden and closed. The rows stay.
    expect(await db().link.count({ where: { ownerId: OWNER } })).toBe(COUNT + 1);
    expect(await countLinks(OTHER)).toBe(1);
  });

  it("refuse ids of someone else, too many ids and nonsense", async () => {
    const [foreign] = await newestLinks(OTHER, 1);
    await deleteLinks([foreign.id]);
    await turnOffLinks([foreign.id]);
    expect((await newestLinks(OTHER, 1))[0].state).toBe("on");
    for (const chosen of [[], ["x"], Array(501).fill(foreign.id), null, "all", 5]) {
      expect((await deleteLinks(chosen as never, 1, "delete 1")).ok).toBeUndefined();
    }
    expect(await countLinks(OWNER)).toBe(COUNT);
  });
});
