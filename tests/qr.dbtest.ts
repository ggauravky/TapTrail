import { randomUUID } from "node:crypto";
import { createCanvas } from "@napi-rs/canvas";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const who = vi.hoisted(() => ({ id: null as string | null }));
const limit = vi.hoisted(() => ({ blocked: false }));

vi.mock("next/cache", () => ({ io: async () => {}, revalidatePath: () => {} }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/auth", () => ({
  requireUserId: async () => {
    if (!who.id) throw new Error("sign in");
    return who.id;
  },
  currentUserId: async () => who.id,
}));
vi.mock("@/lib/security/rate-limit", () => ({ allowed: async () => !limit.blocked }));

import { GET as getLogo } from "@/app/api/qr/logos/[id]/route";
import { db } from "@/lib/db";
import { deleteStyle, saveKit, saveStyle } from "@/lib/qr/actions";
import { PLAIN, presets, type Design } from "@/lib/qr/design";
import { getKit, listStyles } from "@/lib/qr/queries";

const OWNER = `test_${randomUUID()}`;
const OTHER = `test_${randomUUID()}`;
const design = presets[1].design;

function png(color: string, side = 64): string {
  const canvas = createCanvas(side, side);
  const context = canvas.getContext("2d");
  context.fillStyle = color;
  context.fillRect(0, 0, side, side);
  return canvas.toBuffer("image/png").toString("base64");
}
const load = (id: string) => getLogo(new Request("http://localhost/x"), { params: Promise.resolve({ id }) });

beforeAll(async () => {
  await db().user.create({ data: { id: OTHER } });
});
beforeEach(() => {
  who.id = OWNER;
  limit.blocked = false;
});
afterAll(async () => {
  await db().user.deleteMany({ where: { id: { in: [OWNER, OTHER] } } });
});

describe("styles", () => {
  it("saves a style for someone who has nothing yet, and shows it only to them", async () => {
    const reply = await saveStyle({ name: "  Summer   menu ", design, logo: null });
    expect(reply).toMatchObject({ ok: true, message: "“Summer menu” saved." });
    expect(await listStyles(OWNER)).toEqual([{ id: reply.id, name: "Summer menu", design, logoId: null }]);
    expect(await listStyles(OTHER)).toEqual([]);
  });

  it("replaces a style with the same name, also with other capitals", async () => {
    const reply = await saveStyle({ name: "SUMMER MENU", design: PLAIN, logo: null });
    expect(reply.message).toBe("“SUMMER MENU” updated.");
    expect(await listStyles(OWNER)).toHaveLength(1);
  });

  it("makes one style when the same form arrives twice at once", async () => {
    await Promise.all([1, 2].map(() => saveStyle({ name: "Twice", design, logo: null })));
    expect((await listStyles(OWNER)).filter(({ name }) => name === "Twice")).toHaveLength(1);
  });

  it("refuses colours that phones cannot read, unknown settings and empty names", async () => {
    const bad = [
      { name: "x", design: { ...PLAIN, color: "#dddddd" }, logo: null },
      { name: "x", design: { ...PLAIN, color: "#ffffff", background: "#000000" }, logo: null },
      { name: "x", design: { ...PLAIN, logoSize: 0.6 }, logo: null },
      { name: "x", design: { ...PLAIN, dots: "<script>" } as unknown as Design, logo: null },
      { name: "   ", design, logo: null },
      { name: "x".repeat(61), design, logo: null },
      { name: "x", design, logo: { id: "1 OR 1=1" } },
      null as never,
    ];
    for (const input of bad) expect((await saveStyle(input)).ok).toBe(false);
    expect((await listStyles(OWNER)).some(({ name }) => name === "x")).toBe(false);
  });

  it("does not let anyone delete another user's style", async () => {
    const { id } = await saveStyle({ name: "Mine", design, logo: null });
    who.id = OTHER;
    expect((await deleteStyle(id!)).ok).toBe(false);
    expect((await deleteStyle("nonsense")).ok).toBe(false);
    expect((await listStyles(OWNER)).some((style) => style.id === id)).toBe(true);
  });

  it("hides a deleted style but keeps it stored, and frees its name", async () => {
    const { id } = await saveStyle({ name: "Old", design, logo: null });
    expect((await deleteStyle(id!)).ok).toBe(true);
    expect((await listStyles(OWNER)).some((style) => style.id === id)).toBe(false);
    expect((await db().qrStyle.findUniqueOrThrow({ where: { id } })).deletedAt).not.toBeNull();
    expect((await saveStyle({ name: "Old", design, logo: null })).id).not.toBe(id);
  });

  it("stops at 50 styles", async () => {
    const have = (await listStyles(OWNER)).length;
    await db().qrStyle.createMany({
      data: Array.from({ length: 50 - have }, (_, index) => ({ ownerId: OWNER, name: `Fill ${index}`, design })),
    });
    expect((await saveStyle({ name: "One more", design, logo: null })).message).toContain("50");
    expect((await saveStyle({ name: "Fill 0", design: PLAIN, logo: null })).ok).toBe(true);
  });
});

describe("logos and the brand kit", () => {
  it("stores a logo once, without metadata, and serves it only to its owner", async () => {
    const first = await saveKit({ design, logo: { png: png("#aa2200") } });
    const again = await saveStyle({ name: "Fill 1", design, logo: { png: png("#aa2200") } });
    expect(first.ok).toBe(true);
    expect(again.logoId).toBe(first.logoId);

    const reply = await load(first.logoId!);
    expect(reply.status).toBe(200);
    expect(reply.headers.get("content-type")).toBe("image/png");
    expect(reply.headers.get("cache-control")).toContain("private");

    who.id = OTHER;
    expect((await load(first.logoId!)).status).toBe(404);
    expect((await load("nonsense")).status).toBe(404);
    who.id = null;
    expect((await load(first.logoId!)).status).toBe(401);
  });

  it("does not let anyone use another user's logo", async () => {
    const kit = await getKit(OWNER);
    who.id = OTHER;
    expect((await saveKit({ design, logo: { id: kit!.logoId! } })).ok).toBe(false);
    expect((await saveStyle({ name: "Theirs", design, logo: { id: kit!.logoId! } })).ok).toBe(false);
    expect(await getKit(OTHER)).toBeNull();
    expect(await listStyles(OTHER)).toEqual([]);
  });

  it("refuses files that are not a small PNG", async () => {
    const files = [
      Buffer.from("<svg onload=alert(1)>").toString("base64"),
      Buffer.from([0xff, 0xd8, 0xff, 0xe0]).toString("base64"),
      png("#000000", 513),
      "not base64!",
      "",
      "A".repeat(200_000),
    ];
    for (const file of files) expect((await saveKit({ design, logo: { png: file } })).ok).toBe(false);
    expect((await getKit(OWNER))?.logoId).not.toBeNull();
  });

  it("replaces the kit and keeps the old logo stored", async () => {
    const before = await getKit(OWNER);
    expect((await saveKit({ design: PLAIN, logo: null })).ok).toBe(true);
    expect(await getKit(OWNER)).toEqual({
      colors: { color: "#000000", color2: null, cornerColor: null, background: "#ffffff" },
      logoId: null,
    });
    expect((await load(before!.logoId!)).status).toBe(200);
  });

  it("stops at 20 logos, also when several arrive at once", async () => {
    for (const group of [0, 8, 16]) {
      await Promise.all(
        Array.from({ length: 8 }, (_, index) =>
          saveKit({ design, logo: { png: png(`rgb(${(group + index) * 9}, 0, 90)`) } }),
        ),
      );
    }
    expect(await db().qrLogo.count({ where: { ownerId: OWNER } })).toBe(20);
  });
});

it("refuses too many changes, blocked accounts and signed-out visitors", async () => {
  limit.blocked = true;
  expect((await saveKit({ design, logo: null })).message).toContain("Wait a minute");
  limit.blocked = false;

  await db().user.update({ where: { id: OTHER }, data: { blockedAt: new Date() } });
  who.id = OTHER;
  expect((await saveStyle({ name: "Blocked", design, logo: null })).ok).toBe(false);

  who.id = null;
  await expect(saveKit({ design, logo: null })).rejects.toThrow("sign in");
});
