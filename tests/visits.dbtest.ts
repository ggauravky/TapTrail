import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const owner = vi.hoisted(() => ({ id: "" }));
const limits = vi.hoisted(() => ({ passwordTries: 0, down: false }));
const background = vi.hoisted((): Promise<unknown>[] => []);

vi.mock("next/server", () => ({ after: (task: () => Promise<unknown>) => void background.push(task()) }));
vi.mock("next/cache", () => ({ io: async () => {}, revalidatePath: () => {} }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/auth", () => ({ requireUserId: async () => owner.id }));
vi.mock("@/lib/security/rate-limit", () => ({
  allowed: async (rule: string) => {
    if (rule !== "password") return true;
    if (limits.down) throw new Error("Redis is down");
    return ++limits.passwordTries <= 10;
  },
  usedUp: async () => false,
  forget: async () => void (limits.passwordTries = 0),
}));

import { GET, HEAD, POST } from "@/app/[code]/route";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { clickRows } from "@/lib/export/clicks";
import { updateLink } from "@/lib/links/actions";
import { randomCode } from "@/lib/links/code";
import { getStats } from "@/lib/stats/queries";

const PERSON = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0.0.0 Safari/537.36";
const SECRET_PLACE = "https://example.com/secret-place";
type Link = { id: string; code: string };

async function make(data: object = {}): Promise<Link> {
  return db().link.create({
    data: { ownerId: owner.id, code: randomCode(), destination: SECRET_PLACE, ...data },
    select: { id: true, code: true },
  });
}

async function call(link: Link, { via = "", agent = PERSON, method = "GET", body, headers = {} }: {
  via?: string;
  agent?: string;
  method?: "GET" | "HEAD" | "POST";
  body?: Record<string, string>;
  headers?: Record<string, string>;
} = {}) {
  const request = new Request(new URL(`/${link.code}${via}`, env().NEXT_PUBLIC_APP_URL), {
    method,
    headers: { "user-agent": agent, "x-real-ip": "203.0.113.7", ...headers },
    ...(body && { body: new URLSearchParams(body) }),
  });
  const handler = { GET, HEAD, POST }[method];
  const reply = await handler(request as never, { params: Promise.resolve({ code: link.code }) });
  // Whatever the reply is, a short link never belongs in search results.
  expect(reply.headers.get("x-robots-tag")).toBe("noindex");
  return reply;
}

const settle = () => Promise.all(background.splice(0));
const clicksOf = async (link: Link) =>
  (await db().link.findUniqueOrThrow({ where: { id: link.id } })).totalClicks;

/** Saves the edit form the way the browser sends it. */
async function edit(link: Link, values: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries({ destination: SECRET_PLACE, ...values })) data.set(name, value);
  const reply = await updateLink(link.id, {}, data);
  expect(reply.errors).toBeUndefined();
  expect(reply.ok).toBe(true);
}

beforeAll(async () => {
  owner.id = `test_${randomUUID()}`;
  await db().user.create({ data: { id: owner.id } });
});
beforeEach(() => {
  limits.passwordTries = 0;
  limits.down = false;
});
afterAll(async () => {
  await settle();
  await db().user.delete({ where: { id: owner.id } });
  await db().$disconnect();
});

describe("click limit", () => {
  it("lets exactly the limit through when many arrive at once", async () => {
    const link = await make({ clickLimit: 5 });
    const replies = await Promise.all(Array.from({ length: 20 }, () => call(link)));
    expect(replies.filter((reply) => reply.status === 302)).toHaveLength(5);
    expect(replies.filter((reply) => reply.status === 410)).toHaveLength(15);
    expect(await clicksOf(link)).toBe(5);
    expect(await db().click.count({ where: { linkId: link.id } })).toBe(5);
    expect((await getStats(owner.id, link.id, 7))?.clicks).toBe(5);
  });

  it("gives the last click to only one of two visitors", async () => {
    const link = await make({ clickLimit: 3, totalClicks: 2 });
    const statuses = (await Promise.all([call(link), call(link)])).map((reply) => reply.status);
    expect(statuses.sort()).toEqual([302, 410]);
    expect(await clicksOf(link)).toBe(3);
  });

  it("spends nothing on bots, previews and HEAD, and does not tell them the address", async () => {
    const link = await make({ clickLimit: 1 });
    for (const visit of [{ agent: "Googlebot/2.1" }, { agent: "WhatsApp/2.23" }, { method: "HEAD" as const }]) {
      const reply = await call(link, visit);
      expect(reply.status).toBe(200);
      expect(reply.headers.get("location")).toBeNull();
      expect(await reply.text()).not.toContain("secret-place");
    }
    expect((await call(link, { headers: { "sec-purpose": "prefetch" } })).status).toBe(503);
    expect(await clicksOf(link)).toBe(0);

    // A person mistaken for a bot presses the button, which counts.
    const pressed = await call(link, { agent: "Googlebot/2.1", method: "POST", body: { from: "" } });
    expect(pressed.status).toBe(303);
    expect(pressed.headers.get("location")).toBe(SECRET_PLACE);
    expect((await call(link)).status).toBe(410);
  });
});

describe("expiry", () => {
  it("stops a link that is still in the cache", async () => {
    const link = await make({ expiresAt: new Date(Date.now() + 2500) });
    expect((await call(link)).status).toBe(302);
    expect((await call(link)).status).toBe(302);
    await new Promise((resolve) => setTimeout(resolve, 2600));
    const reply = await call(link);
    expect(reply.status).toBe(410);
    expect(await reply.text()).toContain("expired");
  });

  it("also stops limited and locked links", async () => {
    const expiresAt = new Date(Date.now() - 1000);
    const locked = await make({ expiresAt, passwordHash: "x" });
    expect((await call(locked)).status).toBe(410);
    expect((await call(locked, { method: "POST", body: { password: "x" } })).status).toBe(410);
    expect((await call(await make({ expiresAt, clickLimit: 9 }))).status).toBe(410);
  });
});

describe("a cached link after an edit", () => {
  it("follows the new rules at once, and the old ones when they are removed", async () => {
    const link = await make();
    expect((await call(link)).headers.get("location")).toBe(SECRET_PLACE);

    await edit(link, { destination: "https://example.com/moved" });
    expect((await call(link)).headers.get("location")).toBe("https://example.com/moved");

    await edit(link, { password: "open sesame" });
    const locked = await call(link);
    expect(locked.status).toBe(200);
    expect(await locked.text()).toContain("This link is locked");

    // Saving something else keeps the password; only the box removes it.
    await edit(link, { tag: "menu" });
    expect((await call(link)).status).toBe(200);
    await edit(link, { removePassword: "on" });
    expect((await call(link)).status).toBe(302);

    await settle();
    await edit(link, { clickLimit: String((await clicksOf(link)) + 1) });
    expect((await call(link)).status).toBe(302);
    expect((await call(link)).status).toBe(410);
    await edit(link, {});
    expect((await call(link)).status).toBe(302);
  });
});

describe("password", () => {
  it("counts only visits with the right password and never shows the address before", async () => {
    const link = await make();
    await edit(link, { password: "open sesame" });
    for (const reply of [
      await call(link),
      await call(link, { method: "HEAD" }),
      await call(link, { agent: "Googlebot/2.1" }),
      await call(link, { method: "POST", body: { password: "wrong one" } }),
      await call(link, { method: "POST", body: {} }),
    ]) {
      expect(reply.headers.get("location")).toBeNull();
      expect(await reply.text()).not.toContain("secret-place");
    }
    expect(await clicksOf(link)).toBe(0);

    const reply = await call(link, {
      via: "?via=whatsapp",
      method: "POST",
      body: { password: "open sesame", from: "news.example" },
    });
    expect(reply.status).toBe(303);
    expect(reply.headers.get("location")).toBe(SECRET_PLACE);
    expect(await clicksOf(link)).toBe(1);
    const click = await db().click.findFirst({ where: { linkId: link.id, trafficType: "HUMAN" } });
    expect(click).toMatchObject({ source: "whatsapp", referrerHost: "news.example" });
  });

  it("stops after ten wrong tries, even with the right one, and when it cannot count", async () => {
    const link = await make();
    await edit(link, { password: "open sesame" });
    for (let i = 0; i < 10; i++) {
      expect((await call(link, { method: "POST", body: { password: `wrong ${i}` } })).status).toBe(403);
    }
    const right = { method: "POST" as const, body: { password: "open sesame" } };
    expect((await call(link, right)).status).toBe(429);
    limits.passwordTries = 0;
    limits.down = true;
    expect((await call(link, right)).status).toBe(503);
    limits.down = false;
    expect((await call(link, right)).status).toBe(303);
  });

  it("spends no click of a limited link on a wrong password", async () => {
    const link = await make({ clickLimit: 1 });
    await edit(link, { clickLimit: "1", password: "open sesame" });
    await call(link, { method: "POST", body: { password: "wrong one" } });
    expect((await call(link, { method: "POST", body: { password: "open sesame" } })).status).toBe(303);
    expect((await call(link, { method: "POST", body: { password: "open sesame" } })).status).toBe(410);
  });
});

describe("sources and export", () => {
  it("counts scans apart, keeps old addresses working and exports only the owner's clicks", async () => {
    const link = await make({ tags: ["=cmd"], destination: "https://example.com/a?b=1" });
    for (const via of ["", "?via=qr", "?via=qr", "?via=Instagram", "?fbclid=1"]) {
      expect((await call(link, { via })).headers.get("location")).toBe("https://example.com/a?b=1");
    }
    await call(link, { agent: "Googlebot/2.1" });
    await settle();
    expect((await getStats(owner.id, link.id, 7))?.sources).toEqual(
      expect.arrayContaining([
        { label: "QR code", clicks: 2 },
        { label: "Plain link", clicks: 2 },
        { label: "Instagram", clicks: 1 },
      ]),
    );

    const day = new Date(new Date().toISOString().slice(0, 10));
    const period = { start: day, until: new Date(day.getTime() + 86_400_000) };
    const read = async (who: string, id: string | null) => {
      let text = "";
      for await (const part of clickRows(who, id, period)) text += part;
      return text;
    };
    const csv = await read(owner.id, link.id);
    expect(csv.trimEnd().split("\r\n")).toHaveLength(6);
    expect(csv).toContain(`"'=cmd"`);
    expect(csv).not.toMatch(/203\.0\.113/);
    const [{ visitorHash }] = await db().dailyVisitor.findMany({ where: { linkId: link.id } });
    expect(csv).not.toContain(visitorHash);
    expect((await read("someone_else", link.id)).trimEnd().split("\r\n")).toHaveLength(1);
    expect((await read("someone_else", null)).trimEnd().split("\r\n")).toHaveLength(1);
  });
});
