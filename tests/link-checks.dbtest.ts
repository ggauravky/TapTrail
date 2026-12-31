import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const who = vi.hoisted(() => ({ id: "" }));
const web = vi.hoisted(() => ({ visits: [] as string[], answers: new Map<string, unknown>(), during: async () => {}, limit: "" }));
vi.mock("next/cache", () => ({ io: async () => {}, revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({ redirect: () => {}, unstable_rethrow: () => {} }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/server", () => ({ after: () => {} }));
vi.mock("@/lib/auth", () => ({ requireUserId: async () => who.id }));
vi.mock("@/lib/security/rate-limit", async (load) => ({
  ...(await load<typeof import("@/lib/security/rate-limit")>()),
  allowed: async (rule: string) => rule !== web.limit,
}));
vi.mock("@/lib/checks/visit", () => ({
  visit: async (url: string) => {
    web.visits.push(url);
    await web.during();
    return web.answers.get(url) ?? { result: "ok", reason: null, status: 200 };
  },
}));
/** The test database is shared, so a run here only sees the links of this file. */
const mine = vi.hoisted(() => ({ tag: Math.random().toString(36).slice(2, 10) }));
vi.mock("@/lib/checks/store", async (load) => {
  const real = await load<typeof import("@/lib/checks/store")>();
  return { ...real, dueLinks: async (now: Date) => (await real.dueLinks(now, 5000)).filter((link) => link.host.includes(mine.tag)) };
});

import { GET } from "@/app/api/cron/links/route";
import { checkNow, setChecks } from "@/lib/checks/actions";
import type { Outcome } from "@/lib/checks/result";
import { runChecks } from "@/lib/checks/run";
import { dueLinks, saveCheck } from "@/lib/checks/store";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { updateLink } from "@/lib/links/actions";
import { randomCode } from "@/lib/links/code";
import { everything } from "@/lib/links/list";
import { countBroken, getOwnLink, linksPage } from "@/lib/links/queries";

const OWNER = `test_check_owner_${mine.tag}`, OTHER = `test_check_other_${mine.tag}`, BLOCKED = `test_check_blocked_${mine.tag}`;
const USERS = [OWNER, OTHER, BLOCKED];
const HOST = `${mine.tag}.example`;
const DAY = 86_400_000;
const gone: Outcome = { result: "failed", reason: "gone", status: 404 };
const fine: Outcome = { result: "ok", reason: null, status: 200 };
const wall: Outcome = { result: "unknown", reason: "refused", status: 403 };
const make = (data: object = {}, host = HOST) =>
  db().link.create({ data: { ownerId: OWNER, code: randomCode(), destination: `https://${host}/${randomCode()}`, host, ...data } });
const check = (id: string) => db().linkCheck.findUniqueOrThrow({ where: { linkId: id } });
const due = async (at = new Date()) => (await dueLinks(at, 5000)).map((link) => link.id);
const broken = async () => (await linksPage(OWNER, { ...everything, show: "broken" })).links.map((link) => link.id);
const clear = () => db().link.deleteMany({ where: { ownerId: { in: USERS } } });

beforeAll(async () => {
  await db().user.createMany({ data: [{ id: OWNER }, { id: OTHER }, { id: BLOCKED, blockedAt: new Date() }] });
});
beforeEach(async () => {
  await clear();
  who.id = OWNER;
  web.visits = [];
  web.answers.clear();
  web.during = async () => {};
  web.limit = "";
});
afterAll(async () => {
  await clear();
  await db().user.deleteMany({ where: { id: { in: USERS } } });
});

describe("the rule of three days", () => {
  it("marks a link only after failures on three days", async () => {
    const link = await make();
    const start = Date.now() - 5 * DAY;
    for (const [day, days] of [[0, 1], [0.0001, 1], [1, 2], [1.0001, 2]] as const) {
      await saveCheck(link, gone, new Date(Math.floor(start / DAY) * DAY + day * DAY));
      expect((await check(link.id)).failedDays).toBe(days);
      expect(await broken()).toEqual([]);
    }
    await saveCheck(link, gone, new Date(start + 2 * DAY));
    expect(await broken()).toEqual([link.id]);
    expect(await countBroken(OWNER)).toBe(1);
    expect(await countBroken(OTHER)).toBe(0);
    // Still on, still the same address.
    const after = await db().link.findUniqueOrThrow({ where: { id: link.id } });
    expect(after).toEqual(link);
  });

  it("keeps the count on an unclear answer and starts again on a good one", async () => {
    const link = await make();
    const at = (day: number) => new Date(Date.now() - (10 - day) * DAY);
    for (const day of [0, 1, 2]) await saveCheck(link, gone, at(day));
    await saveCheck(link, wall, at(3));
    expect(await broken()).toEqual([]);
    expect(await check(link.id)).toMatchObject({ failedDays: 3, result: "unknown", status: 403 });
    await saveCheck(link, fine, at(4));
    expect(await check(link.id)).toMatchObject({ failedDays: 0, failedOn: null, reason: null });
    await saveCheck(link, gone, at(5));
    expect((await check(link.id)).failedDays).toBe(1);
  });

  it("forgets everything once the link leads elsewhere", async () => {
    const link = await make();
    for (const day of [3, 2, 1]) await saveCheck(link, gone, new Date(Date.now() - day * DAY));
    expect(await broken()).toEqual([link.id]);
    const destination = `https://${HOST}/repaired`;
    await db().link.update({ where: { id: link.id }, data: { destination } });
    expect(await broken()).toEqual([]);
    expect(await due()).toEqual([link.id]);
    // A late answer about the old address is thrown away.
    expect(await saveCheck(link, gone, new Date())).toBe(false);
    await saveCheck({ id: link.id, destination }, gone, new Date());
    expect((await check(link.id)).failedDays).toBe(1);
  });

  it("does not mark links that are off", async () => {
    const link = await make();
    for (const day of [3, 2, 1]) await saveCheck(link, gone, new Date(Date.now() - day * DAY));
    await db().link.update({ where: { id: link.id }, data: { disabledAt: new Date() } });
    expect(await broken()).toEqual([]);
    expect((await linksPage(OWNER, everything)).links[0].broken).toBe(false);
  });
});

describe("whose turn it is", () => {
  it("leaves out links that do not open, pictures, switched off checks and blocked people", async () => {
    const past = new Date(Date.now() - DAY);
    const good = await make();
    await make({ disabledAt: past });
    await make({ blockedAt: past });
    await make({ deletedAt: past });
    await make({ expiresAt: past });
    await make({ clickLimit: 1, totalClicks: 1 });
    await make({ ownerId: BLOCKED });
    const picture = await make();
    await db().linkImage.create({ data: { linkId: picture.id, ownerId: OWNER, publicId: `test/${mine.tag}`, width: 1, height: 1, bytes: 1 } });
    const quiet = await make();
    await setChecks(quiet.id, false);
    expect(await due()).toEqual([good.id]);
    await setChecks(quiet.id, true);
    expect((await due()).sort()).toEqual([good.id, quiet.id].sort());
  });

  it("comes back the next night after a failure, and after a week otherwise", async () => {
    const [bad, ok] = [await make(), await make()];
    const now = Date.now();
    await saveCheck(bad, gone, new Date(now));
    await saveCheck(ok, fine, new Date(now));
    expect(await due(new Date(now + DAY / 2))).toEqual([]);
    expect(await due(new Date(now + DAY))).toEqual([bad.id]);
    // The one in doubt goes first.
    expect(await due(new Date(now + 7 * DAY))).toEqual([bad.id, ok.id]);
  });

  it("takes at most 20 links of one website and 50 of one account", async () => {
    const rows = (host: string, count: number) =>
      Array.from({ length: count }, () => ({ ownerId: OWNER, code: randomCode(), destination: `https://${host}/`, host }));
    await db().link.createMany({ data: rows(HOST, 25) });
    expect(await due()).toHaveLength(20);
    await db().link.createMany({ data: ["b", "c", "d"].flatMap((name) => rows(`${name}.${HOST}`, 20)) });
    expect(await due()).toHaveLength(50);
  });
});

describe("a nightly run", () => {
  it("saves every result and opens the same address once", async () => {
    const same = `https://${HOST}/same`;
    const links = [await make({ destination: same }), await make({ destination: same }), await make({}, `b.${HOST}`), await make({}, `c.${HOST}`)];
    web.answers.set(links[2].destination, gone);
    web.answers.set(links[3].destination, wall);
    expect(await runChecks(Date.now(), 0)).toEqual({ due: 4, saved: 4, ok: 2, failed: 1, unknown: 1 });
    expect(web.visits).toHaveLength(3);
    expect(await runChecks(Date.now(), 0)).toMatchObject({ due: 0 });
  });

  it("starts nothing new once its time is used up", async () => {
    await make();
    expect(await runChecks(Date.now() - 240_000, 0)).toMatchObject({ due: 1, saved: 0 });
    expect(web.visits).toEqual([]);
  });

  it("only runs for Vercel", async () => {
    const call = (authorization?: string) => GET(new Request("http://localhost:3000/api/cron/links", { headers: authorization ? { authorization } : {} }));
    vi.spyOn(await import("@/lib/env"), "env").mockReturnValue({ ...env(), CRON_SECRET: "s".repeat(32) });
    expect((await call()).status).toBe(401);
    expect((await call("Bearer wrong")).status).toBe(401);
    const reply = await call(`Bearer ${"s".repeat(32)}`);
    expect(reply.status).toBe(200);
    expect(await reply.json()).toMatchObject({ due: 0 });
    vi.restoreAllMocks();
  });
});

describe("the buttons of an owner", () => {
  it("check at once, and one day still counts once", async () => {
    const link = await make();
    web.answers.set(link.destination, gone);
    for (let press = 0; press < 4; press++) {
      expect(await checkNow(link.id)).toMatchObject({ ok: true, message: "The check failed. The site says that this page does not exist. (Code 404)" });
    }
    expect((await check(link.id)).failedDays).toBe(1);
    expect((await getOwnLink(OWNER, link.id))?.check).toMatchObject({ result: "failed", failedDays: 1 });
  });

  it("do nothing for other people's links, pictures and blocked links", async () => {
    const foreign = await make({ ownerId: OTHER });
    const blocked = await make({ blockedAt: new Date() });
    for (const id of [foreign.id, blocked.id, "x", null as never]) expect((await checkNow(id)).ok).toBeUndefined();
    expect((await setChecks(foreign.id, false)).ok).toBeUndefined();
    expect(web.visits).toEqual([]);
    expect(await db().linkCheck.count({ where: { linkId: { in: [foreign.id, blocked.id] } } })).toBe(0);
  });

  it("stop at the limits, before any visit", async () => {
    const link = await make();
    for (const rule of ["check", "checkSite"]) {
      web.limit = rule;
      expect((await checkNow(link.id)).ok).toBeUndefined();
    }
    expect(web.visits).toEqual([]);
  });

  it("keep the switch off when a check was already on its way, and after the address changed", async () => {
    const link = await make();
    web.during = async () => void (await setChecks(link.id, false));
    await checkNow(link.id);
    expect((await check(link.id)).paused).toBe(true);
    web.during = async () => {};
    const form = new FormData();
    form.set("destination", "https://example.com/other");
    await updateLink(link.id, {}, form);
    expect((await check(link.id)).paused).toBe(true);
    expect(await checkNow(link.id)).toMatchObject({ message: "This link is not checked." });
  });
});
