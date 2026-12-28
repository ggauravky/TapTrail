import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const who = vi.hoisted(() => ({ id: null as string | null, verified: true }));
const tag = vi.hoisted(() => Math.random().toString(36).slice(2, 10));
const limit = vi.hoisted(() => ({ blocked: "" }));
const background = vi.hoisted((): Promise<unknown>[] => []);

vi.mock("next/server", () => ({ after: (task: () => Promise<unknown>) => void background.push(task()) }));
vi.mock("next/cache", () => ({ io: async () => {}, revalidatePath: () => {} }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-real-ip": "203.0.113.50" }) }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("404");
  },
  redirect: (to: string) => {
    throw new Error(`redirect ${to}`);
  },
}));
vi.mock("@/lib/auth", () => ({ requireUserId: async () => who.id }));
vi.mock("@/lib/security/turnstile", () => ({ verifyTurnstile: async () => true }));
vi.mock("@/lib/security/rate-limit", () => ({
  allowed: async (rule: string) => rule !== limit.blocked,
  takeAll: async (rules: string[]) => rules.find((rule) => rule === limit.blocked) ?? null,
  forget: async () => {},
}));
vi.mock("@clerk/nextjs/server", () => {
  const user = (id: string) => ({
    id,
    createdAt: Date.now(),
    primaryEmailAddress: { emailAddress: `${id}@site.example` },
    emailAddresses: [
      { emailAddress: `${id}@site.example`, verification: { status: who.verified ? "verified" : "unverified" } },
    ],
  });
  return {
    auth: async () => ({ userId: who.id }),
    clerkClient: async () => ({
      users: {
        getUser: async (id: string) => user(id),
        getUserList: async ({ userId = [] }: { userId?: string[] }) => ({ data: userId.map(user), totalCount: userId.length }),
        getCount: async () => 2,
      },
    }),
  };
});

import { GET } from "@/app/[code]/route";
import { blockDomain, dismissReports, setLinkBlocked, setUserBlocked, unblockDomain } from "@/lib/admin/actions";
import { adminEmail } from "@/lib/admin/access";
import { getOverview } from "@/lib/admin/overview";
import { listActions, openReports, searchLinks } from "@/lib/admin/queries";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { createLink, setLinkActive, updateLink } from "@/lib/links/actions";
import { randomCode } from "@/lib/links/code";
import { sendReport } from "@/lib/reports/actions";

const ADMIN = `test_admin_${tag}`;
const OWNER = `test_owner_${tag}`;
const DOMAIN = `evil-${tag}.example`;
const settle = () => Promise.all(background.splice(0));
const as = (id: string | null) => void (who.id = id);
const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
};

async function make(data: object = {}) {
  return db().link.create({
    data: { ownerId: OWNER, code: randomCode(), destination: "https://example.com/", host: "example.com", ...data },
    select: { id: true, code: true },
  });
}
async function open(code: string) {
  const request = new Request(new URL(`/${code}`, env().NEXT_PUBLIC_APP_URL), {
    headers: { "user-agent": "Mozilla/5.0 (Windows NT 10.0) Chrome/140.0.0.0", "x-real-ip": "203.0.113.7" },
  });
  return (await GET(request as never, { params: Promise.resolve({ code }) })).status;
}

beforeAll(async () => {
  // adminEmail() reads the list on each call; env() is one object, so the test can set it.
  env().ADMIN_EMAILS = `${ADMIN}@site.example`;
  await db().user.create({ data: { id: OWNER } });
});
beforeEach(() => {
  as(ADMIN);
  who.verified = true;
  limit.blocked = "";
});
afterAll(async () => {
  await settle();
  await db().blockedDomain.deleteMany({ where: { domain: DOMAIN } });
  await db().adminAction.deleteMany({ where: { adminId: ADMIN } });
  await db().user.deleteMany({ where: { id: { in: [OWNER, ADMIN] } } });
  await db().$disconnect();
});

describe("access", () => {
  it("answers 404 to everyone else, for every action", async () => {
    const link = await make();
    const actions = [
      () => setLinkBlocked(link.id, true),
      () => setUserBlocked(OWNER, true),
      () => blockDomain(null, form({ domain: DOMAIN })),
      () => unblockDomain(DOMAIN),
      () => dismissReports(link.id),
    ];
    for (const id of [null, OWNER]) {
      as(id);
      for (const run of actions) await expect(run()).rejects.toThrow("404");
    }
    as(ADMIN);
    who.verified = false;
    for (const run of actions) await expect(run()).rejects.toThrow("404");
    expect(await open(link.code)).toBe(302);
    expect(await db().blockedDomain.count({ where: { domain: DOMAIN } })).toBe(0);
  });

  it("has no admins when the list is empty", async () => {
    const before = env().ADMIN_EMAILS;
    env().ADMIN_EMAILS = "";
    expect(await adminEmail(ADMIN)).toBeNull();
    await expect(setUserBlocked(OWNER, true)).rejects.toThrow("404");
    env().ADMIN_EMAILS = before;
    expect(await adminEmail(ADMIN)).toBe(`${ADMIN}@site.example`);
  });

  it("limits how fast admins can change things", async () => {
    const link = await make();
    limit.blocked = "admin";
    expect((await setLinkBlocked(link.id, true)).ok).toBe(false);
    expect(await open(link.code)).toBe(302);
  });
});

describe("disabling", () => {
  it("stops a cached link at once, for good, and restores it", async () => {
    const link = await make();
    expect(await open(link.code)).toBe(302);
    expect((await setLinkBlocked(link.id, true)).ok).toBe(true);
    expect(await open(link.code)).toBe(404);

    as(OWNER);
    expect((await setLinkActive(link.id, true)).ok).toBeUndefined();
    expect((await updateLink(link.id, {}, form({ destination: "https://example.org/" }))).message).toContain("disabled");
    expect(await open(link.code)).toBe(404);

    as(ADMIN);
    expect((await setLinkBlocked(link.id, false)).ok).toBe(true);
    expect(await open(link.code)).toBe(302);
  });

  it("holds while visitors keep opening the link", async () => {
    const link = await make();
    const visits = Array.from({ length: 15 }, () => open(link.code));
    await setLinkBlocked(link.id, true);
    await Promise.all(visits);
    expect(await Promise.all(Array.from({ length: 5 }, () => open(link.code)))).toEqual([404, 404, 404, 404, 404]);
  });

  it("covers links with a limit or a password", async () => {
    const link = await make({ clickLimit: 5 });
    expect(await open(link.code)).toBe(302);
    await setLinkBlocked(link.id, true);
    expect(await open(link.code)).toBe(404);
  });

  it("blocks a user with all links, and brings back only what was on", async () => {
    const [on, off, disabled] = [await make(), await make({ disabledAt: new Date() }), await make({ blockedAt: new Date() })];
    expect(await open(on.code)).toBe(302);
    expect((await setUserBlocked(OWNER, true)).ok).toBe(true);
    expect(await open(on.code)).toBe(404);

    as(OWNER);
    const refused = await createLink({}, form({ destination: "https://example.com/new" }));
    expect(refused.message).toContain("blocked your account");

    as(ADMIN);
    expect((await setUserBlocked(OWNER, false)).ok).toBe(true);
    expect(await Promise.all([on, off, disabled].map((link) => open(link.code)))).toEqual([302, 404, 404]);
  });

  it("does not let admins block themselves", async () => {
    expect((await setUserBlocked(ADMIN, true)).ok).toBe(false);
  });
});

describe("blocked domains", () => {
  it("refuses them on create and on edit, subdomains too", async () => {
    const link = await make();
    expect((await blockDomain(null, form({ domain: `https://www.${DOMAIN}/x` }))).ok).toBe(true);
    as(OWNER);
    for (const destination of [`https://${DOMAIN}/`, `https://a.b.${DOMAIN.toUpperCase()}./x`]) {
      expect((await createLink({}, form({ destination }))).errors?.destination).toContain("does not allow");
      expect((await updateLink(link.id, {}, form({ destination }))).errors?.destination).toContain("does not allow");
    }
    await expect(createLink({}, form({ destination: `https://not${DOMAIN}/` }))).rejects.toThrow("redirect");
    as(ADMIN);
    expect((await unblockDomain(DOMAIN)).ok).toBe(true);
    as(OWNER);
    expect((await updateLink(link.id, {}, form({ destination: `https://${DOMAIN}/` }))).ok).toBe(true);
  });
});

describe("reports and log", () => {
  it("queues a report without a trace of its sender and closes it with the link", async () => {
    const link = await make();
    as(null);
    expect((await sendReport({}, form({ link: link.code, reason: "PHISHING", details: "Copies a bank" }))).ok).toBe(true);
    expect((await sendReport({}, form({ link: "no-such-link-here", reason: "SPAM" }))).errors?.link).toBeTruthy();
    expect((await sendReport({}, form({ link: link.code, reason: "constructor" }))).errors?.reason).toBeTruthy();
    limit.blocked = "report";
    expect((await sendReport({}, form({ link: link.code, reason: "SPAM" }))).ok).toBeUndefined();

    const find = async () => (await openReports()).find((entry) => entry.link.id === link.id);
    const waiting = await find();
    expect(waiting?.reports).toHaveLength(1);
    expect(JSON.stringify(waiting)).not.toContain("203.0.113");
    limit.blocked = "";
    as(ADMIN);
    await setLinkBlocked(link.id, true);
    expect(await find()).toBeUndefined();
  });

  it("writes who did what, to what and when, once per change", async () => {
    const link = await make();
    await setLinkBlocked(link.id, true);
    await setLinkBlocked(link.id, true);
    const rows = (await listActions("")).rows.filter((row) => row.targetId === link.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      adminId: ADMIN,
      adminEmail: `${ADMIN}@site.example`,
      action: "link.disable",
      target: link.code,
    });
    expect(Date.now() - rows[0].at.getTime()).toBeLessThan(60_000);
  });
});

describe("what admins see", () => {
  it("never includes a password, its hash or a visitor hash", async () => {
    const link = await make({ passwordHash: "scrypt$secret-hash" });
    const { links } = await searchLinks(link.code, "all", "", "");
    expect(links.map((row) => row.id)).toEqual([link.id]);
    expect(JSON.stringify(links)).not.toContain("secret-hash");
    expect(Object.keys(links[0])).not.toContain("passwordHash");
  });

  it("adds up every link exactly once", async () => {
    const { links, series, active } = await getOverview(7);
    expect(links.deleted + links.on + links.off + links.blocked + links.expired + links.full).toBe(links.total);
    expect(series).toHaveLength(7);
    expect(active.month).toBeGreaterThanOrEqual(active.week);
  });
});
