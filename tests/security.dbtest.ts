import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cookiesOf, fakeGoogle } from "./google-kit";

const who = vi.hoisted(() => ({ id: null as string | null }));
const tag = vi.hoisted(() => Math.random().toString(36).slice(2, 10));
const background = vi.hoisted((): Promise<unknown>[] => []);
const wrong = vi.hoisted(() => ({ tries: 0 }));
const errors = vi.hoisted((): string[] => []);

vi.mock("next/server", async (real) => ({
  ...(await real<typeof import("next/server")>()),
  // Later, as in real life: what comes in the meantime is saved along.
  after: (task: () => Promise<unknown>) => void background.push(Promise.resolve().then(task)),
}));
vi.mock("next/cache", () => ({ io: async () => {}, revalidatePath: () => {} }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-real-ip": "203.0.113.50" }) }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("404");
  },
  redirect: (to: string) => {
    throw new Error(`redirect ${to}`);
  },
  unstable_rethrow: () => {},
}));
/** The switches count for the whole site, so this file gets its own. Other test files make links at the same time. */
vi.mock("@/lib/db", async (real) => {
  const original = (await real<typeof import("@/lib/db")>()).db();
  const own = (value: unknown): unknown =>
    Array.isArray(value)
      ? value.map(own)
      : value && typeof value === "object" && !(value instanceof Date)
        ? Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, key === "name" && typeof inner === "string" ? `${tag}:${inner}` : own(inner)]))
        : value;
  const plain = (row: { name?: string }) => (row.name ? { ...row, name: row.name.replace(`${tag}:`, "") } : row);
  const client = original.$extends({
    query: {
      pause: {
        async $allOperations({ args, query }) {
          const reply: unknown = await query(own(args) as typeof args);
          return Array.isArray(reply) ? reply.map(plain) : reply && typeof reply === "object" ? plain(reply) : reply;
        },
      },
    },
  });
  return { db: () => client };
});
vi.mock("@/lib/errors", () => ({ reportError: async (where: string, error: Error) => void errors.push(`${where}: ${error.name}`) }));
vi.mock("@/lib/auth", () => ({ requireUserId: async () => who.id, currentUserId: async () => who.id }));
vi.mock("@/lib/security/turnstile", () => ({ verifyTurnstile: async () => true }));
vi.mock("@/lib/security/rate-limit", () => ({
  allowed: async (rule: string) => rule !== "passwordLink" || ++wrong.tries > 0,
  takeAll: async () => null,
  usedUp: async (rule: string) => rule === "passwordLink" && wrong.tries >= 1000,
  forget: async () => {},
}));

import { NextRequest } from "next/server";
import { POST as submit } from "@/app/[code]/route";
import { GET as callback } from "@/app/api/auth/callback/google/route";
import { closeUserAccess, setPaused, signOutUser } from "@/lib/admin/actions";
import { getSecurity, getSecurityNotice, getUser } from "@/lib/admin/security";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { identity } from "@/lib/identity";
import { createLink } from "@/lib/links/actions";
import { randomCode } from "@/lib/links/code";
import { note } from "@/lib/security/events";
import { hashPassword } from "@/lib/security/password";
import { START } from "@/lib/sign-in/paths";

const ADMIN = `test_admin_${tag}`;
const OWNER = `test_owner_${tag}`;
const SITE = "http://localhost:3000";
const google = fakeGoogle(SITE);
const settle = () => Promise.all(background.splice(0));
const as = (id: string | null) => void (who.id = id);
const newest = new Date();

beforeAll(async () => {
  env().ADMIN_EMAILS = `${ADMIN}@site.example`;
  await db().authUser.createMany({ data: [ADMIN, OWNER].map((id) => ({ id, name: "", email: `${id}@site.example`, emailVerified: true })) });
  await db().user.create({ data: { id: OWNER } });
});
beforeEach(() => as(ADMIN));
afterAll(async () => {
  await settle();
  await db().$executeRaw`DELETE FROM "Pause" WHERE "name" LIKE ${`${tag}:%`}`;
  await db().securityCount.deleteMany({ where: { userId: { endsWith: tag } } });
  await db().adminAction.deleteMany({ where: { adminId: ADMIN } });
  await db().link.deleteMany({ where: { ownerId: OWNER } });
  await db().apiKey.deleteMany({ where: { ownerId: OWNER } });
  await db().user.deleteMany({ where: { id: { in: [OWNER, ADMIN] } } });
  await db().authUser.deleteMany({ where: { email: { endsWith: `${tag}@site.example` } } });
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const newLink = async () => {
  as(OWNER);
  const data = new FormData();
  data.set("destination", "https://example.com/");
  return createLink({}, data).catch((error: Error) => ({ message: error.message }));
};

describe("counting refusals", () => {
  it("adds many up into one row for the hour, and shows whose limit it was", async () => {
    for (let i = 0; i < 250; i++) note("createMinute", OWNER);
    await settle();
    note("createMinute", OWNER);
    await settle();
    const rows = await db().securityCount.findMany({ where: { userId: OWNER } });
    expect(rows.reduce((sum, row) => sum + row.count, 0)).toBe(251);
    expect(rows.length).toBeLessThanOrEqual(2);
    const user = await getUser(OWNER);
    expect(user?.limits).toMatchObject([{ kind: "createMinute", count: 251 }]);
    expect((await getSecurity()).accounts.find(({ id }) => id === OWNER)?.count).toBe(251);
  });
  it("loses nothing when two servers save the same totals at once", async () => {
    const id = `two_${tag}`;
    await Promise.all(Array.from({ length: 20 }, async () => {
      note("change", id);
      await settle();
    }));
    await settle();
    expect((await db().securityCount.aggregate({ where: { userId: id }, _sum: { count: true } }))._sum.count).toBe(20);
  });
  it("saves no address and no code of a visitor", async () => {
    const columns = await db().$queryRaw<{ name: string }[]>`
      SELECT column_name::text AS "name" FROM information_schema.columns WHERE table_name = 'SecurityCount' ORDER BY 1`;
    expect(columns.map(({ name }) => name)).toEqual(["count", "hour", "kind", "userId"]);
  });
  it("sends one alarm when an hour passes the mark, and none after it", async () => {
    const hour = new Date(Math.floor(Date.now() / 3_600_000) * 3_600_000);
    await db().securityCount.deleteMany({ where: { hour, kind: "register", userId: "" } });
    errors.length = 0;
    for (let i = 0; i < 199; i++) note("register");
    await settle();
    expect(errors).toEqual([]);
    note("register");
    await settle();
    note("register");
    await settle();
    expect(errors).toEqual(["Security: UnusualActivity"]);
    expect((await getSecurityNotice()).recent).toBeGreaterThanOrEqual(200);
    expect((await getSecurity()).unusual).toBeGreaterThanOrEqual(200);
    await db().securityCount.deleteMany({ where: { hour, kind: "register", userId: "" } });
  });
});

describe("a link with a password", () => {
  const send = async (code: string, body: BodyInit, headers = {}) =>
    submit(new Request(`${SITE}/${code}`, { method: "POST", body, headers: { "x-real-ip": "203.0.113.7", ...headers } }) as never, {
      params: Promise.resolve({ code }),
    });
  it("refuses a huge form, and shuts after too many wrong tries from everywhere together", async () => {
    const link = await db().link.create({
      data: { ownerId: OWNER, code: randomCode(), destination: "https://example.com/", host: "example.com", passwordHash: await hashPassword("right-one") },
    });
    expect((await send(link.code, `password=${"a".repeat(20_000)}`, { "content-type": "application/x-www-form-urlencoded" })).status).toBe(413);
    wrong.tries = 0;
    expect((await send(link.code, new URLSearchParams({ password: "no" }))).status).not.toBe(302);
    expect(wrong.tries).toBe(1);
    // A right password does not count towards it.
    expect([302, 303]).toContain((await send(link.code, new URLSearchParams({ password: "right-one" }))).status);
    expect(wrong.tries).toBe(1);
    wrong.tries = 1000;
    expect((await send(link.code, new URLSearchParams({ password: "right-one" }))).status).toBe(429);
    wrong.tries = 0;
    await settle();
  });
});

describe("the switches", () => {
  it("are for admins only and refuse unknown names", async () => {
    as(OWNER);
    await expect(setPaused("newLinks", true)).rejects.toThrow("404");
    await expect(signOutUser(ADMIN)).rejects.toThrow("404");
    await expect(closeUserAccess(ADMIN)).rejects.toThrow("404");
    as(ADMIN);
    expect((await setPaused("constructor", true)).ok).toBe(false);
  });
  it("stop new links and open again, with one line in the log for each change", async () => {
    expect((await setPaused("newLinks", true)).ok).toBe(true);
    expect((await setPaused("newLinks", true)).ok).toBe(true);
    expect((await getSecurityNotice()).paused).toContain("New links");
    expect((await newLink()).message).toMatch(/paused new links/);
    as(ADMIN);
    await setPaused("newLinks", false);
    expect((await newLink()).message).toMatch(/redirect/);
    const log = await db().adminAction.findMany({ where: { adminId: ADMIN, targetId: "newLinks" }, orderBy: { at: "asc" } });
    expect(log.map(({ action }) => action)).toEqual(["pause.on", "pause.off"]);
  });
  it("stop new accounts, while known people still get in", async () => {
    const signIn = async (sub: string, email: string) => {
      google.profile = { sub, email };
      const start = await identity().api.signInSocial({
        body: { provider: "google", callbackURL: START, errorCallbackURL: "/sign-in" },
        headers: new Headers({ "x-forwarded-for": "203.0.113.9" }),
        asResponse: true,
      });
      const { url } = (await start.json()) as { url: string };
      const state = new URL(url).searchParams.get("state");
      return callback(new NextRequest(`${SITE}/api/auth/callback/google?code=ok&state=${state}`, { headers: { cookie: cookiesOf(start), "x-forwarded-for": "203.0.113.9" } }));
    };
    const known = `known-${tag}@site.example`;
    expect((await signIn(`k${tag}`, known)).headers.get("location")).not.toContain("error");
    await setPaused("signUps", true);
    const refused = await signIn(`n${tag}`, `new-${tag}@site.example`);
    expect(refused.headers.get("location")).toContain("error=sign_ups_paused");
    expect(await db().authUser.count({ where: { email: `new-${tag}@site.example` } })).toBe(0);
    expect((await signIn(`k${tag}`, known)).headers.get("location")).not.toContain("error");
    await setPaused("signUps", false);
    expect((await signIn(`n${tag}`, `new-${tag}@site.example`)).headers.get("location")).not.toContain("error");
  });
});

describe("protecting one account", () => {
  it("signs out every device and turns off all keys, and keeps links and keys stored", async () => {
    const later = new Date(newest.getTime() + 86_400_000);
    await db().authSession.createMany({
      data: [1, 2].map((n) => ({ id: `s${n}${tag}`, token: `t${n}${tag}`, userId: OWNER, expiresAt: later, createdAt: newest, updatedAt: newest })),
    });
    await db().apiKey.create({ data: { ownerId: OWNER, name: "Test", hash: `h${tag}`, ending: "abcd" } });
    expect(await getUser(OWNER)).toMatchObject({ sessions: 2, keys: 1, apps: 0 });
    expect((await signOutUser(OWNER)).ok).toBe(true);
    expect((await closeUserAccess(OWNER)).ok).toBe(true);
    const user = await getUser(OWNER);
    expect(user).toMatchObject({ sessions: 0, keys: 0, blocked: false });
    expect(user?.actions.map(({ action }) => action).sort()).toEqual(["user.access", "user.signout"]);
    expect(await db().apiKey.count({ where: { ownerId: OWNER } })).toBe(1);
  });
  it("has no page for an unknown user", async () => expect(await getUser(`nobody_${tag}`)).toBeNull());
});
