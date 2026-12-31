import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const background = vi.hoisted((): Promise<unknown>[] => []);
const reports = vi.hoisted((): { where: string; error: unknown }[] => []);
const only = vi.hoisted(() => ({ link: "" }));

vi.hoisted(() => void (process.env.CRON_SECRET = "only-for-tests-".repeat(3)));
vi.mock("next/server", () => ({ after: (task: () => Promise<unknown>) => void background.push(task()) }));
vi.mock("next/cache", () => ({ io: async () => {}, revalidatePath: () => {} }));
vi.mock("@/lib/errors", () => ({ reportError: async (where: string, error: unknown) => void reports.push({ where, error }) }));
vi.mock("@/lib/links/cache", () => ({ readCache: async () => null, writeCache: async () => {} }));
vi.mock("@/lib/security/rate-limit", () => ({
  CLICK_BURST: 500,
  allowed: async () => true,
  usedUp: async () => false,
  forget: async () => {},
}));

/** Other test files leave wrong counts in the same database. With `only.link` set, the job sees just that link. */
vi.mock("@/lib/clicks/daily", async (load) => {
  const real = await load<typeof import("@/lib/clicks/daily")>();
  const findMismatches = async (now: Date) => (await real.findMismatches(now)).filter(({ linkId }) => !only.link || linkId === only.link);
  return { ...real, findMismatches };
});

import { GET as open, POST as submit } from "@/app/[code]/route";
import { GET as daily } from "@/app/api/cron/daily/route";
import { finishedDays, findMismatches, forgetNetworks, markAutomated } from "@/lib/clicks/daily";
import { recordClick, type ClickInput } from "@/lib/clicks/record";
import { db } from "@/lib/db";
import { clickRows, dayRows } from "@/lib/export/clicks";
import { randomCode } from "@/lib/links/code";
import { hashPassword } from "@/lib/security/password";
import { getStats } from "@/lib/stats/queries";

const owner = `test_${randomUUID()}`;
const DAY = 86_400_000;
/** Far in the past, so the job never reads or marks a click of anyone else. */
const NOW = new Date("2020-03-02T01:30:00Z");
const NOON = Date.parse("2020-03-01T12:00:00Z");
const AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";

const make = (data: object = {}) =>
  db().link.create({ data: { ownerId: owner, code: randomCode(), destination: "https://example.com/", ...data }, select: { id: true, code: true } });
const visit = (linkId: string, part: Partial<ClickInput> = {}): ClickInput => ({
  visitId: randomUUID(),
  linkId,
  at: new Date(NOON),
  traffic: "HUMAN",
  device: "MOBILE",
  browser: "Chrome",
  os: "Android",
  country: "IN",
  region: "KA",
  referrerHost: null,
  source: null,
  ip: "203.0.113.1",
  agent: AGENT,
  ...part,
});

/** Saves clicks from one network at these moments, in seconds after noon. */
const arrive = (linkId: string, seconds: number[], browser = "Chrome", networkHash = "n".repeat(43)) =>
  db().click.createMany({
    data: seconds.map((second) => ({
      linkId,
      trafficType: "HUMAN" as const,
      device: "MOBILE" as const,
      browser,
      os: "Android",
      networkHash,
      clickedAt: new Date(NOON + Math.round(second * 1000)),
    })),
  });
const marked = (linkId: string) => db().click.count({ where: { linkId, automated: true } });

/** Repeats exactly, so a test never fails by chance. */
function dice(seed: number) {
  return () => {
    seed = (seed * 1_103_515_245 + 12_345) % 2 ** 31;
    return (seed + 1) / (2 ** 31 + 1);
  };
}
/** People who arrive on their own, `each` seconds apart on average. */
function crowd(size: number, each: number, seed: number): number[] {
  const roll = dice(seed);
  let at = 0;
  return Array.from({ length: size }, () => (at += -Math.log(roll()) * each));
}
const every = (count: number, pause: number, wobble = 0) => {
  const roll = dice(7);
  return Array.from({ length: count }, (_, index) => index * pause + roll() * wobble);
};

beforeAll(async () => {
  await db().user.create({ data: { id: owner } });
});
afterAll(async () => {
  await Promise.all(background.splice(0));
  await db().user.delete({ where: { id: owner } });
  await db().$disconnect();
});

describe("possibly automated clicks", () => {
  it("marks a program, and never a crowd", async () => {
    const names = ["steady", "wobbly", "slow", "tooFew", "lecture", "campus", "flood", "bursts"] as const;
    const links = Object.fromEntries(await Promise.all(names.map(async (name) => [name, (await make()).id]))) as Record<(typeof names)[number], string>;
    // Our own limit lets one click a second through after 500, however people arrive.
    const flood = crowd(500, 0.05, 5);
    await Promise.all([
      arrive(links.steady, every(40, 5)),
      arrive(links.wobbly, every(40, 5, 1)),
      arrive(links.slow, every(600, 60)),
      arrive(links.tooFew, every(20, 5)),
      arrive(links.lecture, crowd(500, 0.1, 1)),
      arrive(links.campus, crowd(2000, 10, 2)),
      arrive(links.flood, [...flood, ...every(400, 1, 0.1).map((second) => 60 + second)]),
      arrive(links.bursts, Array.from({ length: 30 }, () => 0)),
    ]);
    await markAutomated(NOW);
    const found = Object.fromEntries(await Promise.all(names.map(async (name) => [name, await marked(links[name])])));
    expect(found).toEqual({ steady: 40, wobbly: 40, slow: 600, tooFew: 0, lecture: 0, campus: 0, flood: 0, bursts: 0 });
    expect(await markAutomated(NOW)).toBe(0);
  });

  it("leaves people beside a program alone", async () => {
    const { id } = await make();
    await arrive(id, every(60, 5));
    await arrive(id, crowd(60, 5, 3), "Firefox");
    await arrive(id, crowd(60, 5, 4), "Chrome", "o".repeat(43));
    await markAutomated(NOW);
    expect(await db().click.groupBy({ by: ["browser", "networkHash"], where: { linkId: id, automated: true }, _count: true })).toEqual([
      { browser: "Chrome", networkHash: "n".repeat(43), _count: 60 },
    ]);
  });

  it("waits for the day to end", async () => {
    const { id } = await make();
    await arrive(id, every(40, 5));
    await markAutomated(new Date("2020-03-01T23:59:59Z"));
    expect(await marked(id)).toBe(0);
  });

  it("changes no count, and shows the mark in the dashboard and the file", async () => {
    const { id } = await make();
    const start = new Date(new Date().toISOString().slice(0, 10)).getTime() - DAY;
    await Promise.all(Array.from({ length: 25 }, (_, i) => recordClick(visit(id, { at: new Date(start + i * 5000) }))));
    const before = await getStats(owner, id, 7);
    expect(before).toMatchObject({ clicks: 25, automated: 0 });
    // The real clock, but only this test's clicks are even enough to be marked.
    await db().click.updateMany({ where: { linkId: id }, data: { automated: true } });
    expect(await getStats(owner, id, 7)).toEqual({ ...before, automated: 25 });
    let csv = "";
    for await (const part of clickRows(owner, id, { start: new Date(start), until: new Date(start + DAY) })) csv += part;
    expect(csv.match(/"Karnataka","Yes"\r\n/g)).toHaveLength(25);
  });
});

describe("network codes", () => {
  it("change every day and with every link, and are kept for people only", async () => {
    const [one, two] = await Promise.all([make(), make()]);
    const tomorrow = new Date(NOON + DAY);
    await recordClick(visit(one.id));
    await recordClick(visit(one.id, { agent: "another phone" }));
    await recordClick(visit(one.id, { at: tomorrow }));
    await recordClick(visit(one.id, { traffic: "BOT" }));
    await recordClick(visit(two.id));
    const rows = await db().click.findMany({ where: { linkId: { in: [one.id, two.id] } }, orderBy: { id: "asc" } });
    const [first, samePlace, nextDay, bot, otherLink] = rows.map((row) => row.networkHash);
    expect(first).toMatch(/^[\w-]{43}$/);
    expect(samePlace).toBe(first);
    expect(new Set([first, nextDay, otherLink]).size).toBe(3);
    expect(bot).toBeNull();
    expect(JSON.stringify(rows, (_, value: unknown) => (typeof value === "bigint" ? String(value) : value))).not.toContain("203.0.113");
  });

  it("are erased before they are 7 days old, and the clicks stay", async () => {
    const { id } = await make();
    const { from } = finishedDays(NOW);
    await Promise.all([from.getTime() - 1, from.getTime()].map((at) => recordClick(visit(id, { at: new Date(at) }))));
    await forgetNetworks(NOW);
    const rows = await db().click.findMany({ where: { linkId: id }, orderBy: { clickedAt: "asc" } });
    expect(rows.map((row) => row.networkHash !== null)).toEqual([false, true]);
    // The oldest code left goes in the next run, a day later.
    expect(NOW.getTime() + DAY - from.getTime()).toBeLessThan(7 * DAY);
  });
});

describe("comparing the counts", () => {
  const mine = async (linkId: string, now = NOW) => (await findMismatches(now)).filter((row) => row.linkId === linkId);

  it("finds nothing after retries, bots, parallel clicks and erased codes", async () => {
    const { id } = await make();
    const again = visit(id);
    await Promise.all([
      ...Array.from({ length: 10 }, (_, i) => recordClick(visit(id, { ip: `203.0.113.${i % 3}` }))),
      recordClick(again),
      recordClick(again),
      recordClick(visit(id, { traffic: "BOT" })),
      recordClick(visit(id, { traffic: "PREFETCH" })),
      recordClick(visit(id, { at: new Date("2020-02-29T23:59:59.999Z") })),
      recordClick(visit(id, { at: new Date("2020-03-01T00:00:00.000Z") })),
    ]);
    await forgetNetworks(new Date(NOW.getTime() + 30 * DAY));
    expect(await mine(id)).toEqual([]);
  });

  it("finds nothing while clicks keep arriving", async () => {
    const { id } = await make();
    const clicks = Array.from({ length: 30 }, () => recordClick(visit(id, { at: new Date() })));
    const checks = Array.from({ length: 5 }, () => mine(id, new Date()));
    expect((await Promise.all(checks)).flat()).toEqual([]);
    await Promise.all(clicks);
    expect(await mine(id, new Date())).toEqual([]);
  });

  it("ignores old days whose details are gone", async () => {
    const { id } = await make();
    await recordClick(visit(id, { at: new Date("2020-01-15T12:00:00Z") }));
    await db().click.deleteMany({ where: { linkId: id } });
    await db().dailyVisitor.deleteMany({ where: { linkId: id } });
    expect(await mine(id)).toEqual([]);
  });

  it("finds every kind of mistake and repairs nothing", async () => {
    const { id } = await make();
    await recordClick(visit(id));
    await recordClick(visit(id, { traffic: "BOT" }));
    await db().dailyStat.updateMany({ where: { linkId: id }, data: { clicks: 5, visitors: 3, bots: 0 } });
    const wrong = [
      { linkId: id, day: "2020-03-01", what: "bots", counted: 1, stored: 0 },
      { linkId: id, day: "2020-03-01", what: "clicks", counted: 1, stored: 5 },
      { linkId: id, day: "2020-03-01", what: "visitors", counted: 1, stored: 3 },
      { linkId: id, day: null, what: "total", counted: 5, stored: 1 },
    ];
    expect(await mine(id)).toEqual(wrong);
    expect(await mine(id)).toEqual(wrong);
    // A whole day without totals is found as well.
    await db().dailyStat.deleteMany({ where: { linkId: id } });
    expect((await mine(id)).map((row) => row.what)).toEqual(["bots", "clicks", "visitors", "total"]);
    await db().link.delete({ where: { id } });
  });
});

describe("the nightly address", () => {
  const call = (authorization?: string) =>
    daily(new Request("http://localhost:3000/api/cron/daily", { headers: authorization ? { authorization } : {} }));

  it("refuses everyone without the secret", async () => {
    for (const value of [undefined, "", "Bearer ", "Bearer wrong", process.env.CRON_SECRET]) {
      expect((await call(value)).status).toBe(401);
    }
  });

  it("reports a mistake with link and numbers only", async () => {
    const { id } = await make({ totalClicks: 3 });
    reports.length = 0;
    only.link = id;
    const reply = await call(`Bearer ${process.env.CRON_SECRET}`);
    only.link = "";
    await db().link.delete({ where: { id } });
    expect(reply.status).toBe(200);
    expect(await reply.json()).toMatchObject({ mismatches: 1 });
    const error = reports.find((report) => report.where === "Daily check")?.error as Error;
    expect(error.name).toBe("ClickCountMismatch");
    expect(error.message).toContain(`link ${id}, all days, total: counted 0, stored 3`);
  });
});

describe("source tags, from the request to the dashboard", () => {
  it("keeps ?via= through a plain, a limited and a password link", async () => {
    const [plain, limited, locked] = await Promise.all([
      make(),
      make({ clickLimit: 5 }),
      make({ passwordHash: await hashPassword("open sesame") }),
    ]);
    const headers = { "user-agent": AGENT, "x-real-ip": "203.0.113.9", "x-vercel-ip-country": "IN", "x-vercel-ip-country-region": "MH", "sec-ch-ua": '"Brave";v="143", "Chromium";v="143"' };
    const visitLink = async (link: { id: string; code: string }, via: string, body?: URLSearchParams) => {
      const request = new Request(`http://localhost:3000/${link.code}${via}`, { method: body ? "POST" : "GET", headers, body });
      return (await (body ? submit : open)(request as never, { params: Promise.resolve({ code: link.code }) })).status;
    };
    expect(await visitLink(plain, "?via=qr")).toBe(302);
    expect(await visitLink(limited, "?via=QR")).toBe(302);
    expect(await visitLink(locked, "?via=shop-window", new URLSearchParams({ password: "open sesame" }))).toBe(303);
    await Promise.all(background.splice(0));
    const labels = async ({ id }: { id: string }) => {
      const stats = await getStats(owner, id, 7);
      return [stats?.sources, stats?.browsers, stats?.regions].map((list) => list?.map((share) => share.label).join());
    };
    expect(await labels(plain)).toEqual(["QR code", "Brave", "Maharashtra, India"]);
    expect(await labels(limited)).toEqual(["QR code", "Brave", "Maharashtra, India"]);
    expect(await labels(locked)).toEqual(["shop-window", "Brave", "Maharashtra, India"]);
  });
});

describe("daily numbers", () => {
  it("averages daily visitors instead of adding them up", async () => {
    const { id } = await make();
    const today = Date.now();
    // The same three people on two days, and a day without anyone between them.
    for (const at of [today, today - 2 * DAY]) {
      await Promise.all([1, 2, 3].map((n) => recordClick(visit(id, { at: new Date(at), ip: `203.0.113.${n}` }))));
    }
    await recordClick(visit(id, { traffic: "BOT", at: new Date(today) }));
    expect(await getStats(owner, id, 7)).toMatchObject({ clicks: 6, visitorsPerDay: 3, bots: 1 });
    let csv = "";
    for await (const part of dayRows(owner, id, { start: new Date(today - 7 * DAY), until: new Date(today + DAY) })) csv += part;
    const lines = csv.trimEnd().split("\r\n");
    expect(lines[0]).toContain('"Clicks","Daily unique visitors","Bot visits","Left out"');
    expect(lines.slice(1).map((line) => line.split(",").slice(-4).join())).toEqual(['"3","3","0","0"', '"3","3","1","0"']);
    expect(await dayRows("someone_else", id, { start: new Date(today - 7 * DAY), until: new Date() }).return(undefined)).toBeDefined();
    let other = "";
    for await (const part of dayRows("someone_else", id, { start: new Date(0), until: new Date(today + DAY) })) other += part;
    expect(other.trimEnd().split("\r\n")).toHaveLength(1);
  });
});
