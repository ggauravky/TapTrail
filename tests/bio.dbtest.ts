import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const who = vi.hoisted(() => ({ id: "" }));
const tag = vi.hoisted(() => Math.random().toString(36).slice(2, 10).replaceAll(/[^a-z0-9]/g, "x"));
const limit = vi.hoisted(() => ({ blocked: "" }));
const store = vi.hoisted(() => ({ files: new Map<string, Uint8Array>(), down: false, widths: [] as (number | undefined)[] }));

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
vi.mock("@/lib/auth", () => ({ requireUserId: async () => who.id, currentUserId: async () => who.id || null, userOf: async () => (who.id ? { id: who.id } : null), visitorOf: async () => (who.id ? { id: who.id, closed: null } : null) }));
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
  fetchImage: async (publicId: string, width?: number) => {
    store.widths.push(width);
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
import { GET as picture } from "@/app/p/[name]/image/[id]/route";
import { GET as photo } from "@/app/p/[name]/photo/route";
import { GET as open } from "@/app/p/[name]/route";
import { stopAccount } from "@/lib/accounts/delete";
import { dismissPageReports, erasePhoto, setLinkBlocked, setPageBlocked, setUserBlocked } from "@/lib/admin/actions";
import { openPageReports, searchPages } from "@/lib/admin/pages";
import { checkNameFree, claimName, findChoices, getChoice, publicDesign, publishPage, saveDraft, takeOffline, type DraftReply } from "@/lib/bio/actions";
import type { Card, Design } from "@/lib/bio/design";
import { bioStats } from "@/lib/bio/stats";
import { templates } from "@/lib/bio/templates";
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
type Change = Partial<Omit<Design, "cards">> & { cards?: Card[]; published?: boolean };
/** Publishes the page as it is, with some parts changed. Or takes it offline. */
const save = async ({ published = true, ...change }: Change = {}): Promise<DraftReply> => {
  const page = await current();
  return published ? publishPage(page.version, { ...page.design, ...change }) : takeOffline();
};
const draft = async (change: Partial<Design>) => {
  const page = await current();
  return saveDraft(page.version, { ...page.design, ...change });
};
let made = 0;
const entry = (one: { id: string }, title = "Shop", hidden = false): Card => ({ id: `c${++made}`, kind: "link", size: "wide", hidden, from: null, until: null, linkId: one.id, title, note: "", icon: null, image: null });
const linksOf = (design: Design) => design.cards.map((card) => ("linkId" in card ? card.linkId : null));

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
    expect(await current()).toMatchObject({ name: NAME, published: false, fresh: true, version: 0, design: { cards: [] } });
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

it("tells while typing whether a name is free, and offers others", async () => {
  as(ids.RACE);
  expect(await checkNameFree(`new-${tag}`)).toMatchObject({ free: true });
  const taken = await checkNameFree(NAME.toUpperCase());
  expect(taken.free).toBe(false);
  expect(taken.others.length).toBeGreaterThan(0);
  expect(taken.others).not.toContain(NAME);
  expect(await checkNameFree("admin")).toMatchObject({ free: false });
  expect(await checkNameFree(null as never)).toMatchObject({ free: false });
});

describe("saving the page", () => {
  it("publishes links in their order and shows no email", async () => {
    expect(await save({ title: "Maya K", about: "Pots & plants", cards: [entry(shop), entry(blog, "Blog")] })).toMatchObject({ ok: true });
    const { status, html } = await visit();
    expect(status).toBe(200);
    expect(html).toContain("Pots &#38; plants");
    expect(html.indexOf(shop.code)).toBeLessThan(html.indexOf(blog.code));
    expect(html).toContain(`/${shop.code}?via=bio`);
    expect(html).not.toMatch(/site\.example|secret-path|test_bio/);
  });
  it("shows a new order, and hides links, at once", async () => {
    await save({ cards: [entry(blog, "Blog"), entry(shop)] });
    let { html } = await visit();
    expect(html.indexOf(blog.code)).toBeLessThan(html.indexOf(shop.code));
    await save({ cards: [entry(blog, "Blog", true), entry(shop)] });
    ({ html } = await visit());
    expect(html).not.toContain(blog.code);
    await save({ cards: [entry(shop), entry(blog, "Blog")] });
  });
  it("shows a draft to nobody until it is published, and can go back to the public version", async () => {
    await save({ title: "Public", cards: [entry(shop), entry(blog, "Blog")] });
    expect(await draft({ title: "Secret plan", cards: [entry(blog, "Blog")] })).toMatchObject({ ok: true });
    let { html } = await visit();
    expect(html).toContain("Public");
    expect(html).toContain(shop.code);
    expect(html).not.toContain("Secret plan");
    expect(await current()).toMatchObject({ changed: true, design: { title: "Secret plan" } });
    const { design } = await publicDesign();
    expect(design).toMatchObject({ title: "Public" });
    expect(linksOf(design!)).toEqual([shop.id, blog.id]);
    await save();
    ({ html } = await visit());
    expect(html).toContain("Secret plan");
    expect(await current()).toMatchObject({ changed: false });
    await save({ title: "Maya K", cards: [entry(shop), entry(blog, "Blog")] });
  });
  it("never overwrites a newer draft in silence, but takes the same one twice", async () => {
    const { version, design } = await current();
    const mine = { ...design, title: "Tab one" };
    const first = await saveDraft(version, mine);
    const again = await saveDraft(version, mine);
    expect([first.ok, again.ok, again.version]).toEqual([true, true, first.version]);
    const late = await saveDraft(version, { ...design, title: "Tab two" });
    expect(late).toMatchObject({ ok: false, newer: { version: first.version, design: { title: "Tab one" } } });
    expect(Object.keys(late.newer!.links).toSorted()).toEqual([shop.id, blog.id].toSorted());
    expect(await publishPage(version, { ...design, title: "Tab two" })).toMatchObject({ ok: false, newer: { version: first.version } });
    expect((await current()).design.title).toBe("Tab one");
    const now = (await current()).version;
    const both = await Promise.all(["Left", "Right"].map((title) => saveDraft(now, { ...design, title })));
    expect(both.filter((reply) => reply.ok)).toHaveLength(1);
    expect(both.filter((reply) => reply.newer)).toHaveLength(1);
    await save({ cards: [entry(shop)] });
  });
  it("keeps every look, size and kind of card", async () => {
    const before = (await current()).design;
    const { theme } = templates[3];
    const cards: Card[] = [
      { id: "h", kind: "heading", size: "wide", hidden: false, from: null, until: null, title: "My shops" }, { id: "t", kind: "text", size: "small", hidden: false, from: null, until: null, text: "Line one\nLine two" },
      { ...entry(shop), id: "a", size: "small" }, { id: "b", kind: "featured", size: "large", hidden: false, from: null, until: null, linkId: shop.id, title: "Again", note: "New", icon: "star", image: null },
    ];
    expect(await save({ theme, cards })).toMatchObject({ ok: true });
    const { html } = await visit();
    for (const part of ["My shops", "Line one", "Again", theme.light.bg]) expect(html).toContain(part);
    expect(html.split(`/${shop.code}?via=bio`)).toHaveLength(3);
    expect(await db().bioItem.count({ where: { page: { ownerId: ids.MAYA }, linkId: shop.id } })).toBe(1);
    expect((await current()).design).toMatchObject({ theme, cards });
    await save(before);
  });
  it("names the card that is not finished", async () => {
    expect(await save({ cards: [entry(shop), { id: "empty", kind: "text", size: "wide", hidden: false, from: null, until: null, text: " " }] })).toMatchObject({ ok: false, card: "empty" });
    expect(await draft({ cards: [entry(shop), { id: "empty", kind: "text", size: "wide", hidden: false, from: null, until: null, text: "" }] })).toMatchObject({ ok: true });
    expect(await save({ cards: [entry(shop)] })).toMatchObject({ ok: true });
  });
  it("takes over what an older version of the app saves", async () => {
    await save({ cards: [entry(shop), { id: "h", kind: "heading", size: "wide", hidden: false, from: null, until: null, title: "Stays" }] });
    const page = await db().bioPage.findUniqueOrThrow({ where: { ownerId: ids.MAYA }, select: { id: true } });
    await db().bioPage.update({ where: { id: page.id }, data: { title: "From the old app", version: { increment: 1 } } });
    await redis().del(redisKey(`bio4:${shapeOf(NAME)}`));
    const { html } = await visit();
    expect(html).toContain("From the old app");
    expect(html).toContain("Stays");
    expect((await current()).design.title).toBe("From the old app");
    await save({ title: "Maya K", cards: [entry(shop)] });
    expect((await visit()).html).toContain("Maya K");
  });
  it("keeps a link that was taken off, and its place comes back", async () => {
    const before = await db().bioItem.findFirstOrThrow({ where: { linkId: blog.id } });
    expect(before.removedAt).not.toBeNull();
    await save({ cards: [entry(shop), entry(blog, "Blog")] });
    const after = await db().bioItem.findMany({ where: { linkId: blog.id } });
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ id: before.id, removedAt: null });
  });
  it("takes out links of others, and refuses too many cards and wrong texts", async () => {
    expect(await save({ cards: [entry(shop), entry(foreign), entry(blog, "Blog")] })).toMatchObject({ ok: true });
    expect(linksOf((await current()).design)).toEqual([shop.id, blog.id]);
    expect((await visit()).html).not.toContain(foreign.code);
    const wrong: Partial<Design>[] = [
      { cards: [entry(shop, "  ")] }, { cards: [entry(shop, "x".repeat(321))] },
      { cards: Array.from({ length: 31 }, () => entry({ id: crypto.randomUUID() })) },
      { cards: Array.from({ length: 51 }, () => entry(shop)) },
      { title: "x".repeat(241) }, { about: "x".repeat(641) }, { photo: "nonsense" },
    ];
    for (const change of wrong) expect(await save(change), JSON.stringify(change).slice(0, 80)).toMatchObject({ ok: false });
    expect((await publishPage(0.5, (await current()).design)).ok).toBe(false);
    expect(linksOf((await current()).design)).toEqual([shop.id, blog.id]);
  });
  it("holds thirty links", async () => {
    const many = await Promise.all(Array.from({ length: 28 }, (_, at) => link(ids.MAYA, `many${at}`)));
    expect(await save({ cards: [entry(shop), entry(blog, "Blog"), ...many.map((one, at) => entry(one, `Link ${at}`))] })).toMatchObject({ ok: true });
    expect((await visit()).html.match(/<li /g)).toHaveLength(30);
    await save({ cards: [entry(shop), entry(blog, "Blog")] });
  });
  it("stops at the limit for changes and while changes are paused", async () => {
    limit.blocked = "change";
    expect((await save()).ok).toBe(false);
    expect((await claim(`other-${tag}`)).ok).toBeFalsy();
    expect((await takeOffline()).ok).toBe(false);
    limit.blocked = "draft";
    expect((await draft({ title: "Faster" })).ok).toBe(false);
  });
});

describe("links with rules", () => {
  it("leaves out links that are off, blocked, expired, full or deleted", async () => {
    const now = new Date();
    const past = new Date(Date.now() - 1000);
    const closed = await Promise.all([
      link(ids.MAYA, "off", { disabledAt: now }), link(ids.MAYA, "bad", { blockedAt: now }), link(ids.MAYA, "old", { expiresAt: past }), link(ids.MAYA, "full", { clickLimit: 1, totalClicks: 1 }),
    ]);
    expect(await save({ cards: [entry(shop), entry(blog, "Blog"), ...closed.map((one) => entry(one, "Closed"))] })).toMatchObject({ ok: true });
    const { html } = await visit();
    for (const { code } of closed) expect(html).not.toContain(code);
    const { design, links } = await current();
    expect(linksOf(design).map((id) => links[id!].state)).toEqual(["on", "on", "off", "blocked", "expired", "full"]);
  });
  it("shows a locked or limited link without telling where it leads, and the link keeps its rules", async () => {
    const locked = await link(ids.MAYA, "locked", { passwordHash: "x" });
    const limited = await link(ids.MAYA, "limited", { clickLimit: 5 });
    await save({ cards: [entry(shop), entry(blog, "Blog"), entry(locked, "Secret"), entry(limited, "Few")] });
    const { html } = await visit();
    expect(html).toContain("Needs a password");
    expect(html).not.toMatch(/locked\.example|limited\.example/);
    const reply = await openCode(at(`/${locked.code}?via=bio`) as never, { params: Promise.resolve({ code: locked.code }) });
    expect(reply.headers.get("location")).toBeNull();
    expect(await reply.text()).toContain('type="password"');
    await save({ cards: [entry(shop), entry(blog, "Blog")] });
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
    expect((await current()).links[shop.id].clicks).toBe(2);
    await save({});
    expect((await visit()).html).not.toMatch(/\d clicks?</);
    await save({ showCounts: true });
    expect((await visit()).html).toContain("2 clicks<");
    await save({ showCounts: false });
    const all = await bioStats(ids.MAYA, 7);
    expect(all).toMatchObject({ clicks: 2, devices: [{ label: "Desktop", clicks: 2 }], everywhere: null });
    expect(all!.cards[0]).toMatchObject({ id: shop.id, clicks: 2 });
    expect(all!.series.at(-1)).toMatchObject({ clicks: 2 });
    const one = await bioStats(ids.MAYA, 7, shop.id);
    expect(one!.everywhere!.sources).toEqual(expect.arrayContaining([{ label: "Bio page", clicks: 3 }, { label: "QR code", clicks: 1 }]));
    expect(await bioStats(ids.MAYA, 7, foreign.id)).toBeNull();
    expect(await bioStats(ids.EVE, 7, shop.id)).toBeNull();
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
  const upload = async (use = "photo") => {
    const data = new FormData();
    data.set("image", new Blob([png], { type: "image/png" }), "me.png");
    data.set("use", use);
    const sent = new Request(new URL("/api/bio/photo", env().NEXT_PUBLIC_APP_URL), { method: "POST", body: data });
    const body = await sent.arrayBuffer();
    const reply = await sendPhoto(new Request(sent.url, { method: "POST", body, headers: { "content-type": sent.headers.get("content-type") ?? "", "content-length": String(body.byteLength) } }));
    return (await reply.json()) as { id?: string; message?: string };
  };
  const shown = async () => (await photo(at(`/p/${NAME}/photo`), named(NAME))).status;
  const onCard = async (id: string) => (await picture(at(`/p/${NAME}/image/${id}`), { params: Promise.resolve({ name: NAME, id }) })).status;
  const preview = async (id: string) => (await ownPhoto(at(`/api/bio/photo/${id}`), { params: Promise.resolve({ id }) })).status;
  const imageCard = (image: string): Extract<Card, { kind: "image" }> => ({ id: `p${++made}`, kind: "image", size: "wide", hidden: false, from: null, until: null, image, alt: "A pot", caption: "", linkId: null, words: "over", shape: "original", ratio: 1, x: 50, y: 50 });

  it("is public only once it is published, and every file is kept", async () => {
    const first = (await upload()).id!;
    expect(first).toBeTruthy();
    await draft({ photo: first });
    expect(await shown()).toBe(404);
    await save();
    expect(await shown()).toBe(200);
    const second = (await upload()).id!;
    await save({ photo: second });
    expect((await current()).design.photo).toBe(second);
    await save({ photo: null });
    expect(await shown()).toBe(404);
    expect(store.files.size).toBe(2);
  });
  it("can lead to an own link, and stays when that link is closed", async () => {
    const mine = (await upload("card")).id!;
    const linked = { ...imageCard(mine), caption: "My pots", linkId: shop.id };
    expect((await save({ cards: [{ ...linked, caption: "", alt: "" }] })).card).toBe(linked.id);
    expect((await save({ cards: [linked] })).ok).toBe(true);
    expect((await visit()).html).toContain(`href="/${shop.code}?via=bio"`);
    expect(await db().bioItem.findFirst({ where: { linkId: shop.id, removedAt: null }, select: { title: true } })).toEqual({ title: "My pots" });
    await setLinkActive(shop.id, false);
    const closed = (await visit()).html;
    await setLinkActive(shop.id, true);
    expect(closed).toContain(mine);
    expect(closed).not.toContain(`${shop.code}?via=bio`);
    await save({ cards: [{ ...linked, linkId: foreign.id }] });
    expect((await current()).design.cards).toMatchObject([{ kind: "image", image: mine, linkId: null }]);
  });
  it("can be the cover, in the widths of the page and no others", async () => {
    const mine = (await upload("card")).id!;
    const cover = { image: mine, look: "above" as const, x: 50, y: 20 };
    await draft({ cover });
    expect(await onCard(mine)).toBe(404);
    await save({ cover });
    expect((await visit()).html).toContain(`/p/${NAME}/image/${mine}?w=800 800w`);
    store.widths = [];
    for (const width of ["480", "1280", "481", "x", ""]) await picture(at(`/p/${NAME}/image/${mine}?w=${width}`), { params: Promise.resolve({ name: NAME, id: mine }) });
    expect(store.widths).toEqual([480, 1280, undefined, undefined, undefined]);
    as(ids.EVE);
    await save({ cover });
    expect((await current()).design.cover).toBeNull();
    as(ids.MAYA);
    await save({ cover: null });
    expect(await onCard(mine)).toBe(404);
  });
  it("fill a gallery, where each leads to its own link", async () => {
    const [one, two, three] = [(await upload("card")).id!, (await upload("card")).id!, (await upload("card")).id!];
    const shot = (image: string, more: object = {}) => ({ id: `g${++made}`, image, alt: "", caption: "", linkId: null, x: 50, y: 50, ...more });
    const gallery = { id: "gal", kind: "gallery", size: "wide", hidden: false, from: null, until: null, shape: "square", pictures: [shot(one, { caption: "Pots", linkId: shop.id }), shot(two), shot(three, { caption: "Not mine", linkId: foreign.id })] } satisfies Card;
    expect((await save({ cards: [{ ...gallery, pictures: gallery.pictures.slice(0, 1) }] })).card).toBe("gal");
    expect((await save({ cards: [{ ...gallery, pictures: gallery.pictures.map((picture) => ({ ...picture, caption: "" })) }] })).card).toBe("gal");
    expect((await save({ cards: [gallery] })).ok).toBe(true);
    const { html } = await visit();
    expect(html).toContain(`href="/${shop.code}?via=bio"`);
    expect(html).not.toContain(foreign.code);
    expect([await onCard(one), await onCard(two), await onCard(three)]).toEqual([200, 200, 200]);
    await updateLink(shop.id, {}, form({ destination: "https://shop.example/secret-path", expiresAt: new Date(Date.now() + 86_400_000).toISOString() }));
    await setLinkActive(shop.id, false);
    const closed = (await visit()).html;
    await setLinkActive(shop.id, true);
    expect(closed).toContain(one);
    expect(closed).not.toContain(`${shop.code}?via=bio`);
    await save({ cards: [entry(shop)] });
    expect(await onCard(one)).toBe(404);
  });
  it("can lie behind the page, and only the owner's own", async () => {
    const mine = (await upload("card")).id!;
    const backdrop = { image: mine, x: 50, y: 50, dim: 55 };
    await save({ backdrop });
    expect((await visit()).html).toContain(`style="--dim:0.55"`);
    expect(await onCard(mine)).toBe(200);
    as(ids.EVE);
    await save({ backdrop });
    expect((await current()).design.backdrop).toBeNull();
    as(ids.MAYA);
    await save({ backdrop: null });
    expect(await onCard(mine)).toBe(404);
  });
  it("and its card are public only between two dates, also from the cache", async () => {
    const mine = (await upload("card")).id!;
    const at = (ms: number) => new Date(Date.now() + ms).toISOString();
    const sale = { ...imageCard(mine), caption: "Secret sale" };
    expect((await save({ cards: [{ ...sale, from: at(5000), until: at(1000) }] })).card).toBe(sale.id);
    // Saved once. The visits after it read the page from Redis.
    await save({ cards: [entry(shop), { ...sale, from: at(4000), until: at(8000) }] });
    expect([(await visit()).html.includes("Secret sale"), await onCard(mine)]).toEqual([false, 404]);
    await new Promise((resolve) => setTimeout(resolve, 4100));
    expect([(await visit()).html.includes("Secret sale"), await onCard(mine)]).toEqual([true, 200]);
    await new Promise((resolve) => setTimeout(resolve, 4100));
    expect([(await visit()).html.includes("Secret sale"), await onCard(mine)]).toEqual([false, 404]);
  }, 30_000);
  it("can be on a card, and nobody can use a picture of someone else", async () => {
    const mine = (await upload("card")).id!;
    const unused = (await upload("card")).id!;
    await save({ cards: [entry(shop), imageCard(mine)] });
    expect([await onCard(mine), await onCard(unused)]).toEqual([200, 404]);
    as(ids.EVE);
    await save({ cards: [{ ...imageCard(mine), id: "steal", hidden: true }], photo: mine });
    expect((await current()).design).toMatchObject({ photo: null, cards: [{ image: null }] });
    expect(await preview(mine)).toBe(404);
    as(ids.ADMIN);
    const [found] = (await searchPages(NAME, "all", "", "")).pages;
    expect(found.pictures).toContain(mine);
    expect(found.texts).toContain("A pot");
    expect((await erasePhoto(mine, "Harmful")).ok).toBe(true);
    expect(await onCard(mine)).toBe(404);
    expect((await visit()).html).not.toContain(mine);
    as(ids.MAYA);
    await save({ cards: [entry(shop), entry(blog, "Blog")] });
  });
  it("is private while offline, and an admin can erase it for good", async () => {
    const id = (await upload()).id!;
    await save({ photo: id });
    await save({ published: false });
    expect(await shown()).toBe(404);
    expect(await preview(id)).toBe(200);
    as(ids.EVE);
    expect(await preview(id)).toBe(404);
    await expect(erasePhoto(id, "A good reason")).rejects.toThrow();
    as(ids.ADMIN);
    expect(await preview(id)).toBe(200);
    expect((await erasePhoto(id, "")).ok).toBe(false);
    store.down = true;
    expect((await erasePhoto(id, "Harmful")).ok).toBe(false);
    store.down = false;
    expect((await erasePhoto(id, "Harmful")).ok).toBe(true);
    expect(await preview(id)).toBe(404);
    as(ids.MAYA);
    expect((await current()).design.photo).toBeNull();
    await save();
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
    await save();
    expect((await visit()).status).toBe(200);
  });
  it("cannot be brought back by a slow visit that read the old page", async () => {
    await save({ published: false });
    const { writePage } = await import("@/lib/bio/cache");
    await writePage(shapeOf(NAME), { page: { name: NAME, ownerId: ids.MAYA, title: null, about: null, photo: null, cover: null, backdrop: null, theme: templates[0].theme, cards: [], files: {} } });
    expect((await visit()).status).toBe(404);
    await save();
  });
  it("works from the database when Redis has nothing", async () => {
    await redis().del(redisKey(`bio4:${shapeOf(NAME)}`));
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
    expect((await save()).ok).toBe(false);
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
  await save();
  expect((await visit(name)).status).toBe(200);
  await stopAccount(ids.GONE);
  expect((await visit(name)).status).toBe(404);
  as(ids.RACE);
  expect((await claim(name)).error).toMatch(/taken/);
});
