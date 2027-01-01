import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const who = vi.hoisted(() => ({ id: "" }));
const jar = vi.hoisted(() => new Map<string, string>());
const set = vi.hoisted(() => ({ options: null as Record<string, unknown> | null, full: null as string | null, threat: null as string | null }));

vi.mock("next/server", () => ({ after: (task: () => Promise<unknown>) => void task() }));
vi.mock("next/cache", () => ({ io: async () => {}, revalidatePath: () => {} }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-real-ip": "203.0.113.93" }),
  cookies: async () => ({
    has: (name: string) => jar.has(name),
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
    set: (name: string, value: string, options: Record<string, unknown>) => {
      jar.set(name, value);
      set.options = options;
    },
    delete: (name: string) => void jar.delete(name),
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw Object.assign(new Error(`redirect ${to}`), { digest: "NEXT_REDIRECT" });
  },
  unstable_rethrow: () => {},
}));
vi.mock("@/lib/auth", () => ({ requireUserId: async () => who.id, currentUserId: async () => who.id }));
vi.mock("@/lib/security/turnstile", () => ({ verifyTurnstile: async () => true }));
vi.mock("@/lib/security/safe-browsing", () => ({ findThreat: async () => set.threat }));
vi.mock("@/lib/security/rate-limit", () => ({
  allowed: async (rule: string) => set.full !== rule,
  takeAll: async (rules: string[]) => rules.find((rule) => rule === set.full) ?? null,
}));

import { db } from "@/lib/db";
import { dropPending, keepLink, keepLinkPlain, makePending, openPending } from "@/lib/landing/actions";
import { PENDING_COOKIE } from "@/lib/landing/pending";
import { createLinkHere } from "@/lib/links/actions";
import { TAKEN } from "@/lib/links/create";
import { HINT_COOKIE, PENDING_PAGE, signInPath } from "@/lib/sign-in/paths";

const tag = Math.random().toString(36).slice(2, 10);
const OWNER = `test_paste_${tag}`;
const OTHER = `test_other_${tag}`;
const ADDRESS = `https://site.example/${tag}?private=1`;

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
};
const keep = (fields: Record<string, string> = {}) => keepLink(form({ address: ADDRESS, ...fields }));
const make = (requestKey = "") => makePending(form({ requestKey }));
const count = () => db().link.count({ where: { ownerId: OWNER } });
async function made(requestKey?: string) {
  const reply = await make(requestKey);
  if (!("made" in reply)) throw new Error(JSON.stringify(reply));
  return reply.made;
}

beforeAll(async () => {
  await db().user.createMany({ data: [{ id: OWNER }, { id: OTHER }] });
});
beforeEach(async () => {
  who.id = OWNER;
  jar.clear();
  Object.assign(set, { options: null, full: null, threat: null });
  await db().link.deleteMany({ where: { ownerId: { in: [OWNER, OTHER] } } });
});
afterAll(async () => {
  await db().user.deleteMany({ where: { id: { startsWith: "test_", endsWith: tag } } });
  await db().$disconnect();
});

describe("pasting a link on the landing page", () => {
  it("keeps it in a cookie that scripts cannot read, and makes no link", async () => {
    expect(await keep({ name: `menu-${tag}`, own: "1" })).toEqual({ to: signInPath(PENDING_PAGE) });
    expect(set.options).toMatchObject({ httpOnly: true, sameSite: "lax", maxAge: 1800, path: "/" });
    expect((await openPending()).pending).toMatchObject({ address: ADDRESS, alias: `menu-${tag}`, own: true });
    expect(await count()).toBe(0);
  });

  it("goes straight to the dashboard for someone who is signed in", async () => {
    jar.set(HINT_COOKIE, "1");
    expect(await keep()).toEqual({ to: PENDING_PAGE });
  });

  it("works without scripts too", async () => {
    await expect(keepLinkPlain({}, form({ address: ADDRESS }))).rejects.toThrow(`redirect ${signInPath(PENDING_PAGE)}`);
    expect(jar.has(PENDING_COOKIE)).toBe(true);
  });

  it("answers a wrong address or name, and lets a wrong suggestion go", async () => {
    expect((await keep({ address: "http://192.168.1.1" })).errors?.address).toContain("private network");
    expect((await keep({ name: "a b", own: "1" })).errors?.name).toBeTruthy();
    expect(jar.size).toBe(0);
    expect((await keep({ name: "admin", own: "0" })).to).toBeTruthy();
    expect((await openPending()).pending?.alias).toBe("");
  });

  it("stops a network that sends too many", async () => {
    set.full = "paste";
    expect((await keep()).message).toContain("your network");
    expect(jar.size).toBe(0);
  });
});

describe("the popup on the dashboard", () => {
  it("makes the link among the person's own, and forgets the cookie", async () => {
    await keep({ name: `menu-${tag}`, own: "0" });
    const link = await made();
    expect(link).toMatchObject({ taken: undefined });
    expect(new URL(link.short).pathname).toBe(`/menu-${tag}`);
    expect(await db().link.findUnique({ where: { id: link.id } })).toMatchObject({ ownerId: OWNER, destination: ADDRESS, isCustom: true });
    expect(jar.has(PENDING_COOKIE)).toBe(false);
  });

  it("makes one link for two tries, one after the other or at once", async () => {
    await keep();
    const cookie = jar.get(PENDING_COOKIE) ?? "";
    const key = (await openPending()).pending?.key;
    const both = await Promise.all([made(key), made(key)]);
    expect(both[0].id).toBe(both[1].id);
    // The cookie is gone for the tab that was slower.
    expect((await made(key)).id).toBe(both[0].id);
    // An answer that never arrived leaves the cookie.
    jar.set(PENDING_COOKIE, cookie);
    expect((await made(key)).id).toBe(both[0].id);
    expect(await count()).toBe(1);
  });

  it("gives nobody the link of another person", async () => {
    await keep();
    const key = (await openPending()).pending?.key;
    await made(key);
    who.id = OTHER;
    expect(await make(key)).toEqual({ gone: true });
  });

  it("uses a random code when a suggested name is taken, and says so", async () => {
    const name = `taken-${tag}`;
    await db().link.create({ data: { ownerId: OTHER, code: name, destination: ADDRESS, host: "site.example", isCustom: true } });
    await keep({ name, own: "0" });
    const link = await made();
    expect(link.taken).toBe(name);
    expect(new URL(link.short).pathname).toMatch(/^\/[0-9A-Za-z]{7}$/);
    expect(await db().link.findUnique({ where: { id: link.id } })).toMatchObject({ isCustom: false });
  });

  it("asks again when a name that was typed is taken, and the form still makes one link", async () => {
    const name = `typed-${tag}`;
    await db().link.create({ data: { ownerId: OTHER, code: name, destination: ADDRESS, host: "site.example", isCustom: true } });
    await keep({ name, own: "1" });
    expect(await make()).toMatchObject({ refused: { errors: { alias: TAKEN } } });
    expect(await count()).toBe(0);
    const { pending } = await openPending();
    const reply = await createLinkHere({}, form({ destination: ADDRESS, alias: `${name}-2`, requestKey: pending?.key ?? "" }));
    expect(reply).toMatchObject({ ok: true });
    expect(reply.short).toMatch(new RegExp(`/${name}-2$`));
    expect(await count()).toBe(1);
  });

  it("gives the warnings of the normal form for a dangerous address or a lookalike", async () => {
    set.threat = "SOCIAL_ENGINEERING";
    await keep();
    expect(await make()).toMatchObject({ refused: { threat: "SOCIAL_ENGINEERING" } });
    set.threat = null;
    await keep({ address: "https://paypa1.com/login" });
    const reply = await make();
    expect("refused" in reply && reply.refused.errors?.destination).toContain("PayPal");
    expect(await count()).toBe(0);
  });

  it("keeps the link waiting when a limit is reached or the account is blocked", async () => {
    await keep();
    set.full = "createDay";
    expect(await make()).toMatchObject({ refused: { message: expect.stringContaining("200 new links") } });
    set.full = null;
    await db().user.update({ where: { id: OWNER }, data: { blockedAt: new Date() } });
    expect(await make()).toMatchObject({ refused: { message: expect.stringContaining("blocked your account") } });
    await db().user.update({ where: { id: OWNER }, data: { blockedAt: null } });
    expect(jar.has(PENDING_COOKIE)).toBe(true);
    expect(await count()).toBe(0);
  });

  it("makes nothing without the cookie, or once the popup was closed", async () => {
    expect(await openPending()).toEqual({ pending: null });
    expect(await make()).toEqual({ gone: true });
    await keep();
    await dropPending();
    expect(await make()).toEqual({ gone: true });
    expect(await count()).toBe(0);
  });
});
