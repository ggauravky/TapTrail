import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const who = vi.hoisted(() => ({ id: null as string | null }));
vi.mock("next/cache", () => ({ io: async () => {}, revalidatePath: () => {} }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/auth", () => ({
  requireUserId: async () => {
    if (!who.id) throw new Error("sign in");
    return who.id;
  },
  currentUserId: async () => who.id,
}));
vi.mock("@/lib/security/rate-limit", () => ({ allowed: async () => true }));

import { GET as getStyles } from "@/app/api/qr/styles/route";
import { db } from "@/lib/db";
import { getOwnLink } from "@/lib/links/queries";
import { deletePoster, savePoster } from "@/lib/posters/actions";
import { templates } from "@/lib/posters/content";
import { getPoster, listPosters } from "@/lib/posters/queries";
import { saveStyle } from "@/lib/qr/actions";
import { presets } from "@/lib/qr/design";

const OWNER = `test_${randomUUID()}`;
const OTHER = `test_${randomUUID()}`;
const content = templates.poster.sample;
let mine: string;
let gone: string;
let theirs: string;

const link = async (ownerId: string, deletedAt: Date | null = null) =>
  (await db().link.create({ data: { ownerId, code: `t${randomUUID().slice(0, 12)}`, destination: "https://example.com", deletedAt } })).id;
const create = (name: string, linkId = mine, separate = true) =>
  savePoster({ name, content, logo: null, target: { linkId, template: "poster", separate } });
const click = (source: string | null, trafficType: "HUMAN" | "BOT" = "HUMAN", clickedAt = new Date()) =>
  db().click.create({ data: { linkId: mine, source, trafficType, clickedAt, device: "MOBILE" } });

beforeAll(async () => {
  await db().user.createMany({ data: [{ id: OWNER }, { id: OTHER }] });
  [mine, gone, theirs] = await Promise.all([link(OWNER), link(OWNER, new Date()), link(OTHER)]);
});
beforeEach(() => {
  who.id = OWNER;
});
afterAll(async () => {
  await db().user.deleteMany({ where: { id: { in: [OWNER, OTHER] } } });
});

describe("designs", () => {
  it("get their own tag, also when two with one name are saved at once", async () => {
    const replies = await Promise.all([create("Night market"), create("Night market")]);
    expect(replies.every(({ ok }) => ok)).toBe(true);
    expect(replies.map((reply) => ("tag" in reply ? reply.tag : null)).sort()).toEqual(["qr-night-market", "qr-night-market-2"]);
  });

  it("keep link, template and tag when they change", async () => {
    const first = await create("Fixed");
    const reply = await savePoster({ name: "Renamed", content: { ...content, heading: "New" }, logo: null, target: { id: first.id! } });
    expect(reply).toMatchObject({ ok: true, id: first.id, tag: "qr-fixed" });
    expect(await getPoster(OWNER, first.id!)).toMatchObject({ name: "Renamed", template: "poster", tag: "qr-fixed", linkId: mine, content: { heading: "New" } });
  });

  it("belong only to their owner", async () => {
    const { id } = await create("Private");
    who.id = OTHER;
    expect(await getPoster(OTHER, id!)).toBeNull();
    expect(await listPosters(OTHER, 90, mine)).toEqual([]);
    expect(await savePoster({ name: "x", content, logo: null, target: { id: id! } })).toMatchObject({ ok: false });
    expect(await deletePoster(id!)).toMatchObject({ ok: false });
    expect(await create("On a link of someone else")).toMatchObject({ ok: false });
    expect((await getPoster(OWNER, id!))?.name).toBe("Private");
    who.id = null;
    await expect(create("Nobody")).rejects.toThrow("sign in");
  });

  it("cannot be made for a deleted link or another user's link", async () => {
    expect(await create("x", gone)).toMatchObject({ ok: false });
    expect(await create("x", theirs)).toMatchObject({ ok: false });
    expect(await create("x", "1 OR 1=1")).toMatchObject({ ok: false });
  });

  it("are hidden but kept when deleted, and their tag stays taken", async () => {
    const first = await create("Leaving");
    expect(await deletePoster(first.id!)).toMatchObject({ ok: true });
    expect(await getPoster(OWNER, first.id!)).toBeNull();
    expect((await listPosters(OWNER, 90)).some(({ id }) => id === first.id)).toBe(false);
    expect((await db().qrPoster.findUnique({ where: { id: first.id! } }))?.deletedAt).not.toBeNull();
    expect(await create("Leaving")).toMatchObject({ ok: true, tag: "qr-leaving-2" });
  });

  it("refuse bad input", async () => {
    const target = { linkId: mine, template: "poster", separate: true } as const;
    const bad = [
      { name: " ", content, logo: null, target },
      { name: "x", content: { ...content, heading: "x".repeat(81) }, logo: null, target },
      { name: "x", content, logo: { id: randomUUID() }, target },
      { name: "x", content, logo: null, target: { ...target, template: "banner" as "poster" } },
      { name: "x", content, logo: null, target: { ...target, tag: "mine" } as typeof target },
    ];
    for (const input of bad) expect(await savePoster(input)).toMatchObject({ ok: false });
  });

  it("disappear with their link", async () => {
    const linkId = await link(OWNER);
    const { id } = await create("With link", linkId);
    await db().link.update({ where: { id: linkId }, data: { deletedAt: new Date() } });
    expect(await getPoster(OWNER, id!)).toBeNull();
    expect(await listPosters(OWNER, 90, linkId)).toEqual([]);
  });

  it("count human scans with their own tag, in the chosen period", async () => {
    const [a, b, c] = [await create("Door"), await create("Window"), await create("Plain", mine, false)];
    const old = new Date(Date.now() - 40 * 86_400_000);
    await Promise.all([click("qr-door"), click("qr-door"), click("qr-door", "BOT"), click("qr-door", "HUMAN", old), click("qr-window"), click("qr"), click(null)]);
    const scans = async (range: 7 | 30 | 90) => {
      const rows = new Map((await listPosters(OWNER, range, mine)).map((row) => [row.id, row.scans]));
      return [a, b, c].map(({ id }) => rows.get(id!));
    };
    expect(await scans(30)).toEqual([2, 1, null]);
    expect(await scans(90)).toEqual([3, 1, null]);
  });
});

describe("the editor of a link", () => {
  it("opens only for its owner, and not after deletion", async () => {
    expect((await getOwnLink(OWNER, mine))?.id).toBe(mine);
    expect(await getOwnLink(OTHER, mine)).toBeNull();
    expect(await getOwnLink(OWNER, gone)).toBeNull();
    expect(await getOwnLink(OWNER, "not-an-id")).toBeNull();
    expect(await listPosters(OWNER, 90, "not-an-id")).toEqual([]);
  });
});

it("gives saved styles only to their owner", async () => {
  await saveStyle({ name: "Mine", design: presets[1].design, logo: null });
  expect((await (await getStyles()).json()).styles).toHaveLength(1);
  who.id = OTHER;
  expect(await (await getStyles()).json()).toEqual({ styles: [], kit: null });
  who.id = null;
  expect((await getStyles()).status).toBe(401);
});
