import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const who = vi.hoisted(() => ({ id: "" }));
const tag = vi.hoisted(() => Math.random().toString(36).slice(2, 10).replaceAll(/[^a-z0-9]/g, "x"));
const limit = vi.hoisted(() => ({ blocked: "" }));
const store = vi.hoisted(() => ({ files: new Map<string, Uint8Array>(), down: false }));

vi.mock("next/server", () => ({ after: (task: () => Promise<unknown>) => void task() }));
vi.mock("next/cache", () => ({ io: async () => {}, revalidatePath: () => {} }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-real-ip": "203.0.113.71" }) }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("404");
  },
  redirect: (to: string) => {
    throw Object.assign(new Error(`redirect ${to}`), { digest: "NEXT_REDIRECT" });
  },
  unstable_rethrow: (error: { digest?: string }) => {
    if (error.digest) throw error;
  },
}));
vi.mock("@/lib/auth", () => ({ requireUserId: async () => who.id, currentUserId: async () => who.id || null }));
vi.mock("@/lib/security/turnstile", () => ({ verifyTurnstile: async () => true }));
vi.mock("@/lib/security/rate-limit", async (load) => ({
  ...(await load<typeof import("@/lib/security/rate-limit")>()),
  allowed: async (rule: string) => rule !== limit.blocked,
  usedUp: async () => false,
  takeAll: async (rules: string[]) => rules.find((rule) => rule === limit.blocked) ?? null,
  forget: async () => {},
}));
vi.mock("@/lib/images/limits", async (load) => ({ ...(await load<typeof import("@/lib/images/limits")>()), imagesOn: () => true }));
vi.mock("@/lib/images/cloudinary", async (load) => ({
  ...(await load<typeof import("@/lib/images/cloudinary")>()),
  uploadImage: async (bytes: Uint8Array, publicId: string) => {
    store.files.set(publicId, bytes);
    return { publicId, width: 480, height: 480, bytes: bytes.length };
  },
  fetchImage: async (publicId: string) => {
    const file = store.files.get(publicId);
    if (!file) throw new Error("no file");
    return new Response(file.slice()).body;
  },
  destroyImage: async (publicId: string) => {
    if (store.down) throw new Error("down");
    store.files.delete(publicId);
  },
}));

import { GET as openCode } from "@/app/[code]/route";
import { GET as ownPhoto } from "@/app/api/bio/photo/[id]/route";
import { POST as sendPhoto } from "@/app/api/bio/photo/route";
import { GET as card } from "@/app/p/[name]/card/route";
import { GET as photo } from "@/app/p/[name]/photo/route";
import { GET as open } from "@/app/p/[name]/route";
import { stopAccount } from "@/lib/accounts/delete";
import { dismissPageReports, erasePhoto, setLinkBlocked, setPageBlocked, setUserBlocked } from "@/lib/admin/actions";
import { openPageReports, searchPages } from "@/lib/admin/pages";
import { claimName, findChoices, getChoice, removePhoto, savePage, type PageInput } from "@/lib/bio/actions";
import { shapeOf } from "@/lib/bio/names";
import { getEditorPage } from "@/lib/bio/queries";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { createLinkHere, setLinkActive, updateLink } from "@/lib/links/actions";
import { redis, redisKey } from "@/lib/redis";
import { sendReport } from "@/lib/reports/actions";
import { png } from "./image-kit";

const ids = { ADMIN: `test_bio_admin_${tag}`, MAYA: `test_bio_maya_${tag}`, EVE: `test_bio_eve_${tag}`, GONE: `test_bio_gone_${tag}`, RACE: `test_bio_race_${tag}` };
const all = Object.values(ids);
const NAME = `maya-${tag}`;
const as = (id: string) => void (who.id = id);
const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
};
const at = (path: string, headers: Record<string, string> = {}) =>
  new Request(new URL(path, env().NEXT_PUBLIC_APP_URL), {
    headers: { "x-real-ip": "203.0.113.9", "user-agent": "Mozilla/5.0 (Windows NT 10.0) Chrome/140.0.0.0", ...headers },
  });
const named = (name: string) => ({ params: Promise.resolve({ name }) });
const visit = async (name = NAME) => {
  const reply = await open(at(`/@${name}`), named(name));
  return { status: reply.status, to: reply.headers.get("location"), html: await reply.text() };
};
const claim = (name: string) => claimName({}, form({ name }));
const link = (ownerId: string, code: string, more: object = {}) =>
  db().link.create({ data: { ownerId, code: `${code}-${tag}`, destination: `https://${code}.example/secret-path`, host: `${code}.example`, ...more } as never, select: { id: true, code: true } });
const current = async () => (await getEditorPage(who.id))!;
/** Saves the page as it is, with some parts changed. */
const save = async (change: Partial<PageInput> = {}) => {
  const page = await current();
  return savePage({
    version: page.version, title: page.title, about: page.about, showCounts: page.showCounts, published: page.published,
    items: page.items.map((item) => ({ id: item.link.id, title: item.title, hidden: item.hidden })),
    ...change,
  });
};
const entry = (one: { id: string }, title = "Shop", hidden = false) => ({ id: one.id, title, hidden });

let shop: { id: string; code: string };
let blog: { id: string; code: string };
let foreign: { id: string; code: string };

beforeAll(async () => {
  env().ADMIN_EMAILS = `${ids.ADMIN}@site.example`;
  await db().authUser.createMany({ data: all.map((id) => ({ id, name: "", email: `${id}@site.example`, emailVerified: true })) });
  await db().user.createMany({ data: all.map((id) => ({ id })) });
  [shop, blog, foreign] = await Promise.all([link(ids.MAYA, "shop"), link(ids.MAYA, "blog"), link(ids.EVE, "foreign")]);
});
beforeEach(() => {
  as(ids.MAYA);
  limit.blocked = "";
  store.down = false;
});
afterAll(async () => {
  const mine = { ownerId: { in: all } };
  await db().adminAction.deleteMany({ where: { adminId: ids.ADMIN } });
  await db().bioPage.updateMany({ where: mine, data: { photoId: null } });
  await db().pageReport.deleteMany({ where: { page: mine } });
  await db().bioItem.deleteMany({ where: { page: mine } });
  await db().bioName.deleteMany({ where: { page: mine } });
  await db().bioPhoto.deleteMany({ where: { page: mine } });
  await db().bioPage.deleteMany({ where: mine });
  await db().user.deleteMany({ where: { id: { in: all } } });
  await db().authUser.deleteMany({ where: { id: { in: all } } });
});

describe("choosing a name", () => {
  it("makes an offline page that nobody can open", async () => {
    expect(await claim(NAME)).toMatchObject({ ok: true });
    expect(await current()).toMatchObject({ name: NAME, published: false, items: [] });
    expect((await visit()).status).toBe(404);
  });
  it("refuses the name and its lookalikes to others, in any capitals", async () => {
    as(ids.EVE);
    for (const name of [NAME, NAME.toUpperCase(), NAME.replace("-", ""), `rnaya-${tag}`]) expect((await claim(name)).error, name).toMatch(/taken/);
    expect(await getEditorPage(ids.EVE)).toBeNull();
  });
  it("gives one name to only one of two people who ask at the same moment", async () => {
    const replies = await Promise.all([ids.EVE, ids.RACE].map((id) => {
      as(id);
      return claim(`both-${tag}`);
    }));
    expect(replies.filter((reply) => reply.ok)).toHaveLength(1);
    expect(replies.filter((reply) => reply.error)).toHaveLength(1);
    await db().bioName.deleteMany({ where: { page: { ownerId: { in: [ids.EVE, ids.RACE] } } } });
    await db().bioPage.deleteMany({ where: { ownerId: { in: [ids.EVE, ids.RACE] } } });
  });
  it("makes one page when the button is pressed twice", async () => {
    as(ids.EVE);
    const replies = await Promise.all([claim(`eve-${tag}`), claim(`eve-${tag}`)]);
    expect(replies.some((reply) => reply.ok)).toBe(true);
    expect(await db().bioPage.count({ where: { ownerId: ids.EVE } })).toBe(1);
  });
});

describe("saving the page", () => {
  it("publishes links in their order and shows no email", async () => {
    expect(await save({ title: "Maya K", about: "Pots & plants", published: true, items: [entry(shop), entry(blog, "Blog")] })).toMatchObject({ ok: true });
    const { status, html } = await visit();
    expect(status).toBe(200);
    expect(html).toContain("Pots &#38; plants");
    expect(html.indexOf(shop.code)).toBeLessThan(html.indexOf(blog.code));
    expect(html).toContain(`/${shop.code}?via=bio`);
    expect(html).not.toMatch(/site\.example|secret-path|test_bio/);
  });
  it("shows a new order, and hides links, at once", async () => {
    await save({ items: [entry(blog, "Blog"), entry(shop)] });
    let { html } = await visit();
    expect(html.indexOf(blog.code)).toBeLessThan(html.indexOf(shop.code));
    await save({ items: [entry(blog, "Blog", true), entry(shop)] });
    ({ html } = await visit());
    expect(html).not.toContain(blog.code);
    await save({ items: [entry(shop), entry(blog, "Blog")] });
  });
  it("refuses an old copy from another tab, but not the same change sent twice", async () => {
    const page = await current();
    const input: PageInput = { version: page.version, title: "Tab one", about: "", showCounts: false, published: true, items: [entry(shop)] };
    const first = await savePage(input);
    const again = await savePage(input);
    expect([first.ok, again.ok, again.version]).toEqual([true, true, first.version]);
    expect(await savePage({ ...input, title: "Tab two" })).toMatchObject({ ok: false, message: expect.stringMatching(/another tab/) });
    expect((await current()).title).toBe("Tab one");
    const [left, right] = await Promise.all([save({ title: "Left" }), save({ title: "Right" })]);
    expect([left.ok, right.ok].toSorted()).toEqual([false, true]);
  });
  it("keeps a link that was taken off, and its place comes back", async () => {
    const before = await db().bioItem.findFirstOrThrow({ where: { linkId: blog.id } });
    expect(before.removedAt).not.toBeNull();
    await save({ items: [entry(shop), entry(blog, "Blog")] });
    const after = await db().bioItem.findMany({ where: { linkId: blog.id } });
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ id: before.id, removedAt: null });
  });
  it("refuses links of others, doubles, too many and wrong texts", async () => {
    const wrong: Partial<PageInput>[] = [
      { items: [entry(foreign)] },
      { items: [entry(shop), entry(shop)] },
      { items: [entry(shop, "  ")] },
      { items: [entry(shop, "x".repeat(81))] },
      { items: Array.from({ length: 31 }, () => entry({ id: crypto.randomUUID() })) },
      { title: "x".repeat(61) },
      { about: "x".repeat(161) },
      { version: 0 },
    ];
    for (const change of wrong) expect(await save(change), JSON.stringify(change).slice(0, 80)).toMatchObject({ ok: false });
    expect((await current()).items.map((item) => item.link.id)).toEqual([shop.id, blog.id]);
  });
  it("holds thirty links", async () => {
    const many = await Promise.all(Array.from({ length: 28 }, (_, at) => link(ids.MAYA, `many${at}`)));
    expect(await save({ items: [entry(shop), entry(blog, "Blog"), ...many.map((one, at) => entry(one, `Link ${at}`))] })).toMatchObject({ ok: true });
    expect((await visit()).html.match(/<li>/g)).toHaveLength(30);
    await save({ items: [entry(shop), entry(blog, "Blog")] });
  });
  it("stops at the limit for changes and while changes are paused", async () => {
    limit.blocked = "change";
    expect((await save()).ok).toBe(false);
    expect((await claim(`other-${tag}`)).ok).toBeFalsy();
    expect((await removePhoto()).ok).toBe(false);
  });
});

describe("links with rules", () => {
  it("leaves out links that are off, blocked, expired, full or deleted", async () => {
    const now = new Date();
    const past = new Date(Date.now() - 1000);
    const closed = await Promise.all([
      link(ids.MAYA, "off", { disabledAt: now }), link(ids.MAYA, "bad", { blockedAt: now }), link(ids.MAYA, "old", { expiresAt: past }), link(ids.MAYA, "full", { clickLimit: 1, totalClicks: 1 }),
    ]);
    expect(await save({ items: [entry(shop), entry(blog, "Blog"), ...closed.map((one) => entry(one, "Closed"))] })).toMatchObject({ ok: true });
    const { html } = await visit();
    for (const { code } of closed) expect(html).not.toContain(code);
    expect((await current()).items.map((item) => item.link.state)).toEqual(["on", "on", "off", "blocked", "expired", "full"]);
  });
  it("shows a locked or limited link without telling where it leads, and the link keeps its rules", async () => {
    const locked = await link(ids.MAYA, "locked", { passwordHash: "x" });
    const limited = await link(ids.MAYA, "limited", { clickLimit: 5 });
    await save({ items: [entry(shop), entry(blog, "Blog"), entry(locked, "Secret"), entry(limited, "Few")] });
    const { html } = await visit();
    expect(html).toContain("Needs a password");
    expect(html).not.toMatch(/locked\.example|limited\.example/);
    const reply = await openCode(at(`/${locked.code}?via=bio`) as never, { params: Promise.resolve({ code: locked.code }) });
    expect(reply.headers.get("location")).toBeNull();
    expect(await reply.text()).toContain('type="password"');
    await save({ items: [entry(shop), entry(blog, "Blog")] });
  });
  it("changes at once when a link is turned off, blocked or changed elsewhere", async () => {
    expect((await visit()).html).toContain(blog.code);
    await setLinkActive(blog.id, false);
    expect((await visit()).html).not.toContain(blog.code);
    await setLinkActive(blog.id, true);
    expect((await visit()).html).toContain(blog.code);
    as(ids.ADMIN);
    await setLinkBlocked(blog.id, true);
    expect((await visit()).html).not.toContain(blog.code);
    await setLinkBlocked(blog.id, false);
    expect((await visit()).html).toContain(blog.code);
    as(ids.MAYA);
    await updateLink(blog.id, {}, form({ destination: "https://moved.example/" }));
    expect((await visit()).html).toContain("moved.example");
  });
});

describe("clicks", () => {
  const click = (linkId: string, source: string | null, trafficType = "HUMAN", clickedAt = new Date()) =>
    db().click.create({ data: { visitId: crypto.randomUUID(), linkId, source, trafficType, device: "DESKTOP", clickedAt } as never });

  it("count once, as bio, through the short link", async () => {
    const reply = await openCode(at(`/${shop.code}?via=bio`) as never, { params: Promise.resolve({ code: shop.code }) });
    expect([reply.status, reply.headers.get("location")]).toEqual([302, "https://shop.example/secret-path"]);
    await expect.poll(() => db().click.findMany({ where: { linkId: shop.id }, select: { source: true } }), { timeout: 10_000 }).toEqual([{ source: "bio" }]);
    expect((await db().link.findUniqueOrThrow({ where: { id: shop.id } })).totalClicks).toBe(1);
  });
  it("stay private until the owner shows them, and then only those of people from the page", async () => {
    await click(shop.id, "bio");
    await click(shop.id, "qr");
    await click(shop.id, null);
    await click(shop.id, "bio", "BOT");
    await click(shop.id, "bio", "HUMAN", new Date(Date.now() - 86_400_000)); // Before the link was on the page.
    expect((await current()).items[0].clicks).toBe(2);
    await save({});
    expect((await visit()).html).not.toMatch(/\d clicks?</);
    await save({ showCounts: true });
    expect((await visit()).html).toContain("2 clicks<");
    await save({ showCounts: false });
  });
});

describe("adding links", () => {
  it("offers only own links", async () => {
    const { links } = await findChoices(tag);
    expect(links.length).toBeGreaterThan(2);
    expect(links.map((one) => one.id)).not.toContain(foreign.id);
    expect(await getChoice(foreign.id)).toBeNull();
    expect(await getChoice("nonsense")).toBeNull();
    expect((await getChoice(shop.id))?.code).toBe(shop.code);
  });
  it("makes a short link from a new address, once, with the same checks", async () => {
    const requestKey = crypto.randomUUID();
    const values = { destination: "https://fresh.example/", alias: `fresh-${tag}`, requestKey };
    const made = await createLinkHere({}, form(values));
    expect(made.id).toBeTruthy();
    expect((await createLinkHere({}, form(values))).id).toBe(made.id);
    for (const destination of ["http://127.0.0.1/", "http://10.0.0.8/", "javascript:alert(1)", new URL("/x", env().NEXT_PUBLIC_APP_URL).href]) {
      const refused = await createLinkHere({}, form({ destination, requestKey: crypto.randomUUID() }));
      expect(refused.id, destination).toBeUndefined();
    }
  });
});

describe("the photo", () => {
  const upload = async () => {
    const data = new FormData();
    data.set("image", new Blob([png], { type: "image/png" }), "me.png");
    const sent = new Request(new URL("/api/bio/photo", env().NEXT_PUBLIC_APP_URL), { method: "POST", body: data });
    const body = await sent.arrayBuffer();
    const reply = await sendPhoto(new Request(sent.url, { method: "POST", body, headers: { "content-type": sent.headers.get("content-type") ?? "", "content-length": String(body.byteLength) } }));
    return (await reply.json()) as { id?: string; message?: string };
  };
  const shown = async () => (await photo(at(`/p/${NAME}/photo`), named(NAME))).status;
  const preview = async (id: string) => (await ownPhoto(at(`/api/bio/photo/${id}`), { params: Promise.resolve({ id }) })).status;

  it("is shown on the page, replaced and removed, and every file is kept", async () => {
    expect(await shown()).toBe(404);
    const first = await upload();
    expect(first.id).toBeTruthy();
    expect(await shown()).toBe(200);
    const second = await upload();
    expect((await current()).photo).toBe(second.id);
    expect(await preview(first.id!)).toBe(404);
    expect((await removePhoto()).ok).toBe(true);
    expect(await shown()).toBe(404);
    expect(store.files.size).toBe(2);
  });
  it("is private while offline, and an admin can erase it for good", async () => {
    const { id } = await upload();
    await save({ published: false });
    expect(await shown()).toBe(404);
    expect(await preview(id!)).toBe(200);
    as(ids.EVE);
    expect(await preview(id!)).toBe(404);
    await expect(erasePhoto(id!, "A good reason")).rejects.toThrow();
    as(ids.ADMIN);
    expect(await preview(id!)).toBe(200);
    expect((await erasePhoto(id!, "")).ok).toBe(false);
    store.down = true;
    expect((await erasePhoto(id!, "Harmful")).ok).toBe(false);
    store.down = false;
    expect((await erasePhoto(id!, "Harmful")).ok).toBe(true);
    expect(await preview(id!)).toBe(404);
    as(ids.MAYA);
    expect((await current()).photo).toBeNull();
    await save({ published: true });
  });
});

describe("going online and offline", () => {
  it("is a real 404 while offline, also for the share image", async () => {
    expect((await card(at(`/p/${NAME}/card`), named(NAME))).status).toBe(200);
    await save({ published: false });
    const { status, html } = await visit();
    expect(status).toBe(404);
    expect(html).not.toContain(shop.code);
    expect((await card(at(`/p/${NAME}/card`), named(NAME))).status).toBe(404);
    await save({ published: true });
    expect((await visit()).status).toBe(200);
  });
  it("cannot be brought back by a slow visit that read the old page", async () => {
    await save({ published: false });
    const { writePage } = await import("@/lib/bio/cache");
    await writePage(shapeOf(NAME), { page: { name: NAME, title: null, about: null, photo: null, items: [] } });
    expect((await visit()).status).toBe(404);
    await save({ published: true });
  });
  it("works from the database when Redis has nothing", async () => {
    await redis().del(redisKey(`bio1:${shapeOf(NAME)}`));
    expect((await visit()).status).toBe(200);
  });
});

describe("changing the name", () => {
  it("leads the old name to the new one, and keeps it", async () => {
    expect((await claim(`maya2-${tag}`)).ok).toBe(true);
    expect(await visit()).toMatchObject({ status: 302, to: `/@maya2-${tag}` });
    expect((await visit(`MAYA2-${tag}`.toUpperCase())).to).toBe(`/@maya2-${tag}`);
    as(ids.RACE);
    expect((await claim(NAME)).error).toMatch(/taken/);
  });
  it("can go back, and stops after three new names in 30 days", async () => {
    expect((await claim(NAME)).ok).toBe(true);
    expect((await visit()).status).toBe(200);
    expect((await claim(`maya3-${tag}`)).ok).toBe(true);
    expect((await claim(`maya4-${tag}`)).ok).toBe(true);
    expect((await claim(`maya5-${tag}`)).error).toMatch(/three times/);
    expect((await claim(NAME)).ok).toBe(true);
  });
});

describe("reports and admins", () => {
  const report = (values: Record<string, string>) => sendReport({}, form({ reason: "PHISHING", details: "Copies a bank", ...values }));

  it("keeps a report about a page, and tells when there is none", async () => {
    expect((await report({ link: `@${NAME}` })).ok).toBe(true);
    expect((await report({ link: new URL(`/@${NAME}`, env().NEXT_PUBLIC_APP_URL).href })).ok).toBe(true);
    expect((await report({ link: `@nobody-${tag}` })).errors?.link).toBeTruthy();
    const open = (await openPageReports()).find(({ page }) => page.name === NAME);
    expect(open?.reports).toHaveLength(2);
    expect(open?.page).toMatchObject({ state: "online", owner: { id: ids.MAYA } });
  });
  it("finds pages by name, lookalike, earlier name and owner", async () => {
    for (const query of [NAME, `@${NAME.toUpperCase()}`, `maya3-${tag}`, `${ids.MAYA}@site.example`]) {
      const { pages } = await searchPages(query, "all", "", "");
      expect(pages.map(({ name }) => name), query).toEqual([NAME]);
    }
    expect((await searchPages(NAME, "blocked", "", "")).pages).toEqual([]);
  });
  it("lets only admins disable a page, and its owner cannot bring it back", async () => {
    const { id } = await db().bioPage.findUniqueOrThrow({ where: { ownerId: ids.MAYA } });
    await expect(setPageBlocked(id, true)).rejects.toThrow();
    await expect(dismissPageReports(id)).rejects.toThrow();
    expect((await visit()).status).toBe(200);
    as(ids.ADMIN);
    expect((await dismissPageReports(id)).ok).toBe(true);
    expect((await setPageBlocked(id, true)).ok).toBe(true);
    expect((await visit()).status).toBe(404);
    as(ids.MAYA);
    expect((await save({ published: true })).ok).toBe(false);
    expect((await claim(`maya6-${tag}`)).ok).toBeFalsy();
    expect((await visit()).status).toBe(404);
    const reply = await openCode(at(`/${shop.code}`) as never, { params: Promise.resolve({ code: shop.code }) });
    expect(reply.status).toBe(302);
    as(ids.ADMIN);
    expect((await setPageBlocked(id, false)).ok).toBe(true);
    expect((await visit()).status).toBe(200);
    const log = await db().adminAction.findMany({ where: { adminId: ids.ADMIN }, select: { action: true } });
    expect(log.map(({ action }) => action)).toEqual(expect.arrayContaining(["page.dismiss", "page.disable", "page.restore", "photo.erase"]));
  });
  it("closes the page with its blocked owner, and opens it again", async () => {
    as(ids.ADMIN);
    await setUserBlocked(ids.MAYA, true);
    expect((await visit()).status).toBe(404);
    await setUserBlocked(ids.MAYA, false);
    expect((await visit()).status).toBe(200);
  });
});

it("closes the page of a deleted account and keeps its name", async () => {
  as(ids.GONE);
  const name = `gone-${tag}`;
  await claim(name);
  await save({ published: true });
  expect((await visit(name)).status).toBe(200);
  await stopAccount(ids.GONE);
  expect((await visit(name)).status).toBe(404);
  as(ids.RACE);
  expect((await claim(name)).error).toMatch(/taken/);
});
