import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const who = vi.hoisted(() => ({ id: null as string | null }));
const tag = vi.hoisted(() => Math.random().toString(36).slice(2, 10));
const limit = vi.hoisted(() => ({ blocked: "" }));
const cache = vi.hoisted(() => ({ down: false }));
const background = vi.hoisted((): Promise<unknown>[] => []);

vi.mock("next/server", () => ({ after: (task: () => Promise<unknown>) => void background.push(task()) }));
vi.mock("next/cache", () => ({ io: async () => {}, revalidatePath: () => {} }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-real-ip": "203.0.113.60" }) }));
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
vi.mock("@/lib/auth", () => ({ requireUserId: async () => who.id }));
vi.mock("@/lib/security/turnstile", () => ({ verifyTurnstile: async () => true }));
vi.mock("@/lib/security/rate-limit", async (load) => ({
  ...(await load<typeof import("@/lib/security/rate-limit")>()),
  allowed: async (rule: string) => rule !== limit.blocked,
  usedUp: async () => false,
  takeAll: async (rules: string[]) => rules.find((rule) => rule === limit.blocked) ?? null,
  forget: async () => {},
}));
vi.mock("@/lib/links/cache", async (load) => {
  const real = await load<typeof import("@/lib/links/cache")>();
  return { ...real, updateCache: async (codes: string[], closed: boolean) => (cache.down ? false : real.updateCache(codes, closed)) };
});
vi.mock("@clerk/nextjs/server", () => {
  const user = (id: string) => ({
    id,
    createdAt: Date.now(),
    primaryEmailAddress: { emailAddress: `${id}@site.example` },
    emailAddresses: [{ emailAddress: `${id}@site.example`, verification: { status: "verified" } }],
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

import { GET, HEAD, POST } from "@/app/[code]/route";
import { GET as exportCsv } from "@/app/api/export/route";
import { GET as qr } from "@/app/api/links/[id]/qr/route";
import { deleteLink, setLinkBlocked, undeleteLink } from "@/lib/admin/actions";
import { listActions, openReports, searchLinks } from "@/lib/admin/queries";
import { findMismatches, forgetNetworks } from "@/lib/clicks/daily";
import { claimClick, recordClick, type ClickInput } from "@/lib/clicks/record";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { createLink, deleteAndLeave, deleteLinks, setLinkActive, turnOffLinks, updateLink } from "@/lib/links/actions";
import { writeCache } from "@/lib/links/cache";
import { randomCode } from "@/lib/links/code";
import { linkItems } from "@/lib/links/queries";
import { sendReport } from "@/lib/reports/actions";
import { hashPassword } from "@/lib/security/password";
import { getAllStats, getStats, getTopLinks } from "@/lib/stats/queries";

const ADMIN = `test_del_admin_${tag}`;
const OWNER = `test_del_owner_${tag}`;
const OTHER = `test_del_other_${tag}`;
const DOMAIN = `evil-del-${tag}.example`;
const settle = async () => {
  while (background.length > 0) await Promise.all(background.splice(0));
};
const as = (id: string | null) => void (who.id = id);
const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
};
const make = (data: object = {}) =>
  db().link.create({
    data: { ownerId: OWNER, code: randomCode(), destination: "https://example.com/", host: "example.com", ...data },
  });
const headers = { "user-agent": "Mozilla/5.0 (Windows NT 10.0) Chrome/140.0.0.0", "x-real-ip": "203.0.113.7" };
async function visit(code: string, handler: typeof GET = GET, init: RequestInit = {}) {
  const request = new Request(new URL(`/${code}`, env().NEXT_PUBLIC_APP_URL), { headers, ...init });
  return handler(request as never, { params: Promise.resolve({ code }) });
}
const open = async (code: string) => (await visit(code)).status;
const click = (linkId: string): ClickInput => ({
  visitId: crypto.randomUUID(),
  linkId,
  at: new Date(),
  traffic: "HUMAN",
  device: "MOBILE",
  browser: "Chrome",
  os: "Android",
  country: "IN",
  region: null,
  referrerHost: null,
  source: null,
  ip: "203.0.113.8",
  agent: "x",
});
const day = () => new Date().toISOString().slice(0, 10);
async function exported(link?: string) {
  const query = new URLSearchParams({ from: day(), to: day(), rows: "days", ...(link && { link }) });
  const reply = await exportCsv(new Request(`http://localhost/api/export?${query}`) as never);
  return { status: reply.status, text: await reply.text() };
}

beforeAll(async () => {
  env().ADMIN_EMAILS = `${ADMIN}@site.example`;
  await db().user.createMany({ data: [OWNER, OTHER].map((id) => ({ id })) });
});
beforeEach(() => {
  as(OWNER);
  limit.blocked = "";
  cache.down = false;
});
afterAll(async () => {
  await settle();
  await db().blockedDomain.deleteMany({ where: { domain: DOMAIN } });
  await db().adminAction.deleteMany({ where: { adminId: ADMIN } });
  await db().user.deleteMany({ where: { id: { in: [OWNER, OTHER, ADMIN] } } });
  await db().$disconnect();
});

describe("a deleted link never redirects", () => {
  it("stops at once, though it was in the cache a moment ago", async () => {
    const link = await make();
    expect(await open(link.code)).toBe(302);
    expect(await open(link.code)).toBe(302);
    expect((await deleteLinks([link.id])).ok).toBe(true);
    // A visit that read the old row just before cannot put it back.
    await writeCache(link.code, { id: link.id, url: link.destination, expiresAt: null });
    expect(await open(link.code)).toBe(404);
    expect(await open(link.code.toUpperCase())).toBe(404);
    expect((await visit(link.code, HEAD, { method: "HEAD" })).status).toBe(404);
  });

  it("stops links with a limit or a password, also for a form that is already open", async () => {
    const limited = await make({ clickLimit: 5 });
    const locked = await make({ passwordHash: await hashPassword("a test password") });
    expect(await open(limited.code)).toBe(302);
    expect(await open(locked.code)).toBe(200);
    await deleteLinks([limited.id, locked.id]);
    expect([await open(limited.code), await open(locked.code)]).toEqual([404, 404]);
    const sent = await visit(locked.code, POST, { method: "POST", body: form({ password: "a test password" }) });
    expect(sent.status).toBe(404);
    expect(sent.headers.get("location")).toBeNull();
  });

  it("stays closed in the database itself, whatever a cache or an older version says", async () => {
    const link = await make();
    await deleteLinks([link.id]);
    expect(await claimClick(click(link.id))).toBeNull();
    const row = await db().link.findUniqueOrThrow({ where: { id: link.id } });
    // Versions from before "deletedAt" look at this column only.
    expect(row.disabledAt).toEqual(row.deletedAt);
    expect(row).toMatchObject({ deletedBy: OWNER, totalClicks: 0 });
    // Someone who was sent on just before the deletion is still counted.
    await recordClick(click(link.id));
    expect((await db().link.findUniqueOrThrow({ where: { id: link.id } })).totalClicks).toBe(1);
  });

  it("says so when the cache cannot be reached", async () => {
    const link = await make();
    cache.down = true;
    const reply = await deleteAndLeave(link.id);
    expect(reply).toMatchObject({ ok: true, message: expect.stringContaining("ten minutes") });
  });
});

describe("deleting your own links", () => {
  it("needs the owner", async () => {
    const link = await make();
    as(OTHER);
    await deleteLinks([link.id]);
    expect((await turnOffLinks([link.id])).message).toContain("already off");
    expect(await open(link.code)).toBe(302);
    expect(await db().link.findUniqueOrThrow({ where: { id: link.id } })).toMatchObject({ deletedAt: null, disabledAt: null });
  });

  it("hides it everywhere for the owner, and keeps every row", async () => {
    const gone = await make({ tags: ["old"] });
    const kept = await make();
    for (const link of [gone, gone, kept]) await recordClick(click(link.id));
    const before = await getAllStats(OWNER, 7);
    expect((await getTopLinks(OWNER, 7)).map((link) => link.label)).toContain(gone.code);

    await expect(deleteAndLeave(gone.id)).rejects.toThrow("redirect /dashboard/links");
    expect((await linkItems(OWNER)).map((link) => link.id)).not.toContain(gone.id);
    const after = await getAllStats(OWNER, 7);
    expect(before.clicks - after.clicks).toBe(2);
    expect(before.devices[0].clicks - after.devices[0].clicks).toBe(2);
    expect((await getTopLinks(OWNER, 7)).map((link) => link.label)).not.toContain(gone.code);
    expect(await getStats(OWNER, gone.id, 7)).toBeNull();
    expect((await qr(new Request("http://localhost/qr") as never, { params: Promise.resolve({ id: gone.id }) })).status).toBe(404);
    const all = await exported();
    expect(all.text).toContain(kept.code);
    expect(all.text).not.toContain(gone.code);
    expect((await exported(gone.id)).status).toBe(404);

    expect((await setLinkActive(gone.id, true)).message).toContain("no longer exists");
    expect((await updateLink(gone.id, {}, form({ destination: "https://example.com/new" }))).message).toContain("no longer exists");
    expect(await db().click.count({ where: { linkId: gone.id } })).toBe(2);
    expect(await db().dailyVisitor.count({ where: { linkId: gone.id } })).toBe(1);
  });

  it("never gives the name to anyone again", async () => {
    const code = `gone-${tag}`;
    const link = await make({ code, isCustom: true });
    await deleteLinks([link.id]);
    for (const [user, alias] of [[OWNER, code], [OTHER, code.toUpperCase()]]) {
      as(user);
      const reply = await createLink({}, form({ destination: "https://example.com/again", alias }));
      expect(reply.errors?.alias).toContain("taken");
    }
  });

  it("makes a new link when an old form is sent again after its link was deleted", async () => {
    const requestKey = crypto.randomUUID();
    const send = () => createLink({}, form({ destination: "https://example.com/form", requestKey })).catch((error: Error) => error.message);
    const first = await send();
    expect(await send()).toBe(first);
    await deleteLinks([String(first).split("/").pop() ?? ""]);
    const second = await send();
    expect(second).toMatch(/^redirect \/dashboard\/links\//);
    expect(second).not.toBe(first);
  });

  it("counts against the limits like any change", async () => {
    const link = await make();
    limit.blocked = "change";
    expect((await deleteLinks([link.id])).ok).toBeUndefined();
    expect(await open(link.code)).toBe(302);
  });
});

describe("many links at once", () => {
  it("changes only what is the owner's and needs it", async () => {
    const [on, off, disabled] = [await make(), await make({ disabledAt: new Date() }), await make({ blockedAt: new Date() })];
    const foreign = await make({ ownerId: OTHER });
    expect(await open(on.code)).toBe(302);
    const reply = await turnOffLinks([on.id, on.id, off.id, disabled.id, foreign.id]);
    expect(reply).toMatchObject({ ok: true, message: expect.stringContaining("1 link turned off. 3 links") });
    expect(await open(on.code)).toBe(404);
    expect(await open(foreign.code)).toBe(302);
    expect((await setLinkActive(on.id, true)).ok).toBe(true);
    expect(await open(on.code)).toBe(302);

    await deleteLinks([on.id, off.id, disabled.id, foreign.id]);
    expect(await db().link.count({ where: { id: { in: [on.id, off.id, disabled.id] }, deletedAt: { not: null } } })).toBe(3);
    expect(await open(foreign.code)).toBe(302);
  });

  it("refuses lists that make no sense", async () => {
    const id = crypto.randomUUID();
    for (const ids of [[], ["1; DROP TABLE"], [id, null], "all", null, Array.from({ length: 501 }, () => id)]) {
      expect((await deleteLinks(ids as string[])).ok).toBeUndefined();
      expect((await turnOffLinks(ids as string[])).ok).toBeUndefined();
    }
  });

  it("does not let a blocked user change links", async () => {
    const owner = `${OTHER}_b`;
    await db().user.create({ data: { id: owner, blockedAt: new Date() } });
    const link = await make({ ownerId: owner });
    as(owner);
    expect((await turnOffLinks([link.id])).message).toContain("blocked your account");
    await db().user.delete({ where: { id: owner } });
  });
});

describe("admins", () => {
  it("are the only ones who can delete or restore any link", async () => {
    const link = await make();
    for (const user of [OWNER, OTHER, null]) {
      as(user);
      await expect(deleteLink(link.id, "not an admin")).rejects.toThrow("404");
      await expect(undeleteLink(link.id)).rejects.toThrow("404");
    }
    expect(await open(link.code)).toBe(302);
  });

  it("delete with a reason that is logged, and still see the link", async () => {
    const link = await make();
    as(null);
    await sendReport({}, form({ link: link.code, reason: "PHISHING" }));
    as(ADMIN);
    for (const reason of ["", "  a ", "x".repeat(301), undefined]) expect((await deleteLink(link.id, reason as string)).ok).toBe(false);
    expect(await deleteLink(link.id, " Copies a bank ")).toMatchObject({ ok: true });
    expect((await deleteLink(link.id, "Copies a bank")).message).toContain("already");
    expect(await open(link.code)).toBe(404);

    const { rows } = await listActions("");
    expect(rows.find((row) => row.targetId === link.id)).toMatchObject({ action: "link.delete", target: link.code, reason: "Copies a bank" });
    expect((await openReports()).some((item) => item.link.id === link.id)).toBe(false);
    const { links } = await searchLinks(link.code, "deleted", "", "");
    expect(links).toMatchObject([{ id: link.id, state: "deleted", deleted: { byOwner: false } }]);
    expect((await searchLinks(link.code, "all", "", "")).links).toHaveLength(1);
    as(null);
    expect((await sendReport({}, form({ link: link.code, reason: "SPAM" }))).errors?.link).toBeTruthy();
  });

  it("keep the reports when the owner deletes the link", async () => {
    const link = await make();
    as(null);
    await sendReport({}, form({ link: link.code, reason: "PHISHING" }));
    as(OWNER);
    await deleteLinks([link.id]);
    as(ADMIN);
    expect((await openReports()).find((item) => item.link.id === link.id)?.link.deleted?.byOwner).toBe(true);
  });

  it("restore a link as it was before", async () => {
    const [on, off] = [await make(), await make({ disabledAt: new Date(Date.now() - 60_000) })];
    await deleteLinks([on.id, off.id]);
    as(ADMIN);
    expect((await undeleteLink(on.id)).message).toContain("works again");
    expect((await undeleteLink(off.id)).message).toContain("stays closed");
    expect((await undeleteLink(on.id)).ok).toBe(false);
    expect([await open(on.code), await open(off.code)]).toEqual([302, 404]);
    const { rows } = await listActions("");
    expect(rows.find((row) => row.targetId === on.id)).toMatchObject({ action: "link.undelete", reason: expect.stringContaining("its owner") });
  });

  it("cannot bypass a block, a deleted account, a limit or a blocked domain by restoring", async () => {
    const blockedOwner = `${OTHER}_x`;
    const deletedOwner = `${OTHER}_y`;
    await db().user.createMany({ data: [{ id: blockedOwner, blockedAt: new Date() }, { id: deletedOwner, deletedAt: new Date() }] });
    const links = await Promise.all([
      make({ blockedAt: new Date() }),
      make({ ownerId: blockedOwner }),
      make({ ownerId: deletedOwner }),
      make({ clickLimit: 1, totalClicks: 1 }),
      make({ expiresAt: new Date(Date.now() - 1000) }),
    ]);
    const listed = await make({ destination: `https://www.${DOMAIN}/x`, host: `www.${DOMAIN}` });
    await db().blockedDomain.create({ data: { domain: DOMAIN } });
    as(ADMIN);
    for (const link of [...links, listed]) await deleteLink(link.id, "For the test");
    for (const link of links) expect((await undeleteLink(link.id)).message).toContain("stays closed");
    expect(await undeleteLink(listed.id)).toMatchObject({ ok: false, message: expect.stringContaining("blocked domain") });
    const statuses = [];
    for (const link of [...links, listed]) statuses.push(await open(link.code));
    expect(statuses).toEqual([404, 404, 404, 410, 410, 404]);
    // The other way round: lifting a block does not bring back a deleted link.
    await setLinkBlocked(listed.id, true);
    await setLinkBlocked(listed.id, false);
    expect(await open(listed.code)).toBe(404);
    await db().user.deleteMany({ where: { id: { in: [blockedOwner, deletedOwner] } } });
  });
});

it("the daily check still covers deleted links", async () => {
  const link = await make();
  await recordClick(click(link.id));
  await deleteLinks([link.id]);
  const old = new Date(Date.now() - 8 * 86_400_000);
  await db().click.updateMany({ where: { linkId: link.id }, data: { networkHash: "n".repeat(43), clickedAt: old } });
  await forgetNetworks(new Date());
  expect(await db().click.count({ where: { linkId: link.id, networkHash: null } })).toBe(1);
  // One total that does not fit is still noticed on a deleted link.
  await db().link.update({ where: { id: link.id }, data: { totalClicks: 7 } });
  expect((await findMismatches(new Date())).some((row) => row.linkId === link.id)).toBe(true);
});
