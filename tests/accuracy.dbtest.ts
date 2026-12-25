import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const background = vi.hoisted((): Promise<unknown>[] => []);
const limit = vi.hoisted(() => ({ open: true, misses: 0 }));
/** What happens to the next statements: an error before they run, or after they were saved. */
const faults = vi.hoisted((): ("before" | "after")[] => []);

vi.mock("next/server", () => ({ after: (task: () => Promise<unknown>) => void background.push(task()) }));
vi.mock("next/cache", () => ({ io: async () => {}, revalidatePath: () => {} }));
vi.mock("@/lib/errors", () => ({ reportError: async () => {} }));
vi.mock("@/lib/links/cache", () => ({ readCache: async () => null, writeCache: async () => {} }));
vi.mock("@/lib/security/rate-limit", () => ({
  allowed: async (rule: string) => {
    if (rule === "miss") limit.misses++;
    return rule !== "click" || limit.open;
  },
  usedUp: async () => limit.misses >= 60,
  forget: async () => {},
}));
vi.mock("@/lib/db", async (load) => {
  const real = await load<typeof import("@/lib/db")>();
  const run = async (work: () => Promise<unknown>, sql: TemplateStringsArray) => {
    const fault = sql.join("").includes('INTO "Click"') ? faults.shift() : undefined;
    if (fault === "before") throw new Error("Connection refused");
    const result = await work();
    if (fault === "after") throw new Error("Connection lost before the answer");
    return result;
  };
  const wrapped = new Proxy({} as ReturnType<typeof real.db>, {
    get(_, name: "$queryRaw" | "$executeRaw") {
      const client = real.db();
      if (name !== "$queryRaw" && name !== "$executeRaw") return Reflect.get(client, name);
      return (sql: TemplateStringsArray, ...values: unknown[]) => run(() => client[name](sql, ...values), sql);
    },
  });
  return { db: () => wrapped };
});

import { GET, POST } from "@/app/[code]/route";
import { claimClick, recordClick, type ClickInput } from "@/lib/clicks/record";
import { db } from "@/lib/db";
import { clickRows } from "@/lib/export/clicks";
import { randomCode } from "@/lib/links/code";
import { getAllStats, getStats } from "@/lib/stats/queries";

const owner = `test_${randomUUID()}`;
const PERSON = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
const PLACE = "https://example.com/place";
type Made = { id: string; code: string };

const make = (data: object = {}): Promise<Made> =>
  db().link.create({ data: { ownerId: owner, code: randomCode(), destination: PLACE, ...data }, select: { id: true, code: true } });

const visit = (linkId: string, part: Partial<ClickInput> = {}): ClickInput => ({
  visitId: randomUUID(),
  linkId,
  at: new Date(),
  traffic: "HUMAN",
  device: "DESKTOP",
  browser: "Chrome",
  os: "Windows",
  country: "IN",
  region: "KA",
  referrerHost: null,
  source: null,
  ip: "203.0.113.1",
  agent: "test",
  ...part,
});

/** Every place that holds a count, side by side. They must always say the same. */
async function counts(linkId: string) {
  const [link, rows, bots, days] = await Promise.all([
    db().link.findUniqueOrThrow({ where: { id: linkId } }),
    db().click.count({ where: { linkId, trafficType: "HUMAN" } }),
    db().click.count({ where: { linkId, trafficType: { not: "HUMAN" } } }),
    db().dailyStat.aggregate({ where: { linkId }, _sum: { clicks: true, visitors: true, bots: true, skipped: true } }),
  ]);
  expect([rows, days._sum.clicks ?? 0]).toEqual([link.totalClicks, link.totalClicks]);
  expect(days._sum.bots ?? 0).toBe(bots);
  return { clicks: rows, bots, visitors: days._sum.visitors ?? 0, skipped: days._sum.skipped ?? 0 };
}

const open = (link: Made, headers: Record<string, string> = {}, body?: Record<string, string>) =>
  (body ? POST : GET)(
    new Request(`http://localhost:3000/${link.code}`, {
      method: body ? "POST" : "GET",
      headers: { "user-agent": PERSON, "x-real-ip": "203.0.113.7", ...headers },
      ...(body && { body: new URLSearchParams(body) }),
    }) as never,
    { params: Promise.resolve({ code: link.code }) },
  );
const settle = () => Promise.all(background.splice(0));

beforeAll(async () => {
  await db().user.create({ data: { id: owner } });
});
beforeEach(() => {
  faults.length = 0;
  limit.open = true;
  limit.misses = 0;
});
afterAll(async () => {
  await settle();
  await db().user.delete({ where: { id: owner } });
  await db().$disconnect();
});

describe("saving again after an error", () => {
  it.each(["before", "after"] as const)("counts a visit once when the connection breaks %s saving", async (fault) => {
    const { id } = await make();
    faults.push(fault);
    await recordClick(visit(id));
    faults.push(fault);
    await recordClick(visit(id, { traffic: "BOT" }));
    expect(await counts(id)).toEqual({ clicks: 1, bots: 1, visitors: 1, skipped: 0 });
  });

  it("gives the last place to the visitor who already took it", async () => {
    const { id } = await make({ clickLimit: 1 });
    faults.push("after");
    expect(await claimClick(visit(id))).toBe(PLACE);
    expect(await claimClick(visit(id))).toBeNull();
    expect((await counts(id)).clicks).toBe(1);
  });

  it("counts the same visit once when it is saved many times at one moment", async () => {
    const { id } = await make({ clickLimit: 5 });
    const same = visit(id);
    expect(await Promise.all(Array.from({ length: 6 }, () => claimClick(same)))).toEqual(Array(6).fill(PLACE));
    expect((await counts(id)).clicks).toBe(1);
  });

  it("shows a page and counts nothing when the database stays down", async () => {
    const link = await make({ clickLimit: 1 });
    faults.push("before", "before", "before");
    const reply = await open(link);
    expect(reply.status).toBe(503);
    expect(await reply.text()).toContain("Try again in a moment");
    expect((await counts(link.id)).clicks).toBe(0);
    expect((await open(link)).status).toBe(302);
  });
});

describe("visits that were lost or counted twice", () => {
  it("sends a preload no address, so opening the link is counted", async () => {
    const link = await make();
    const preload = await open(link, { "sec-purpose": "prefetch" });
    expect([preload.status, preload.headers.get("location")]).toEqual([503, null]);
    expect((await open(link)).status).toBe(302);
    await settle();
    expect(await counts(link.id)).toMatchObject({ clicks: 1, bots: 1 });
  });

  it("counts a visitor who was sent on just before the link was turned off", async () => {
    const { id } = await make({ disabledAt: new Date() });
    await recordClick(visit(id));
    expect((await counts(id)).clicks).toBe(1);
  });

  it("counts a button pressed twice once, also on the last place", async () => {
    const link = await make({ clickLimit: 1 });
    const form = await (await open(link, { "user-agent": "Googlebot/2.1" })).text();
    const sent = { visit: /name="visit" value="([^"]+)"/.exec(form)?.[1] ?? "" };
    const twice = await Promise.all([open(link, {}, sent), open(link, {}, sent)]);
    twice.push(await open(link, {}, sent));
    expect(twice.map((reply) => reply.headers.get("location"))).toEqual([PLACE, PLACE, PLACE]);
    expect((await open(link, {}, { visit: randomUUID() })).status).toBe(410);
    await settle();
    expect((await counts(link.id)).clicks).toBe(1);

    // Later on, the same form cannot be used to pass the limit.
    await db().click.updateMany({ where: { visitId: sent.visit }, data: { clickedAt: new Date(Date.now() - 61_000) } });
    expect((await open(link, {}, sent)).status).toBe(410);
  });

  it("does not take a visit of another link", async () => {
    const [one, two] = [await make(), await make({ clickLimit: 1, totalClicks: 1 })];
    const other = visit(one.id);
    await recordClick(other);
    expect((await open(two, {}, { visit: other.visitId })).status).toBe(410);
  });
});

describe("limit per network", () => {
  it("turns away people who guess codes, not a crowd that opens a real link", async () => {
    const link = await make();
    const crowd = await Promise.all(Array.from({ length: 70 }, () => open(link)));
    expect(crowd.every((reply) => reply.status === 302)).toBe(true);
    const guess = () => open({ id: "", code: randomCode() });
    expect((await Promise.all(Array.from({ length: 60 }, guess))).every((reply) => reply.status === 404)).toBe(true);
    expect((await guess()).status).toBe(429);
    await settle();
    expect(await counts(link.id)).toMatchObject({ clicks: 70, visitors: 1 });
  });

  it("records how many people were left out, and drops bots", async () => {
    const { id } = await make();
    await recordClick(visit(id));
    limit.open = false;
    await Promise.all([1, 2, 3].map(() => recordClick(visit(id))));
    await recordClick(visit(id, { traffic: "BOT" }));
    expect(await counts(id)).toEqual({ clicks: 1, bots: 0, visitors: 1, skipped: 3 });
    expect(await getStats(owner, id, 7)).toMatchObject({ clicks: 1, skipped: 3 });
  });
});

describe("days and details", () => {
  it("puts visits around midnight and the end of a month on the right day everywhere", async () => {
    const { id } = await make();
    for (const at of ["2026-11-30T23:59:59.999Z", "2026-12-01T00:00:00.000Z", "2026-12-01T23:59:59.999Z"]) {
      await recordClick(visit(id, { at: new Date(at) }));
    }
    const days = await db().dailyStat.findMany({ where: { linkId: id }, orderBy: { day: "asc" } });
    expect(days.map((day) => [day.day.toISOString().slice(0, 10), day.clicks, day.visitors])).toEqual([
      ["2026-11-30", 1, 1],
      ["2026-12-01", 2, 1],
    ]);
    const lines = async (start: string, until: string) => {
      let text = "";
      for await (const part of clickRows(owner, id, { start: new Date(start), until: new Date(until) })) text += part;
      return text.trimEnd().split("\r\n").slice(1);
    };
    expect(await lines("2026-11-30", "2026-12-01")).toHaveLength(1);
    expect(await lines("2026-12-01", "2026-12-02")).toHaveLength(2);
  });

  it("shows browser and system, and keeps old clicks without them", async () => {
    const { id } = await make();
    await recordClick(visit(id, { browser: "Firefox", os: "Linux", country: null, region: null, device: "OTHER" }));
    await recordClick(visit(id));
    await db().click.create({ data: { linkId: id, trafficType: "HUMAN", device: "MOBILE" } });
    const stats = await getStats(owner, id, 7);
    const labels = (shares?: { label: string }[]) => shares?.map((share) => share.label).sort();
    expect(labels(stats?.browsers)).toEqual(["Chrome", "Firefox", "Not recorded"]);
    expect(labels(stats?.systems)).toEqual(["Linux", "Not recorded", "Windows"]);
    expect(labels(stats?.countries)).toEqual(["India", "Unknown"]);
    expect(labels(stats?.regions)).toEqual(["Karnataka, India", "Unknown"]);
    const today = new Date(new Date().toISOString().slice(0, 10));
    let csv = "";
    for await (const part of clickRows(owner, id, { start: today, until: new Date(today.getTime() + 86_400_000) })) csv += part;
    expect(csv).toContain('"Browser","Operating system","Region (approximate)","Possibly automated"\r\n');
    expect(csv).toContain('"Unknown","Other","Firefox","Linux","Unknown","No"\r\n');
    expect(csv).toContain('"IN","Desktop","Chrome","Windows","Karnataka","No"\r\n');
    expect(csv).toContain('"Phone","","","Unknown","No"\r\n');
  });

  it("adds up to the same number in the total, the chart and the lists", async () => {
    const link = await make();
    await Promise.all(Array.from({ length: 12 }, (_, i) => recordClick(visit(link.id, { ip: `203.0.113.${i % 5}` }))));
    const stats = await getStats(owner, link.id, 7);
    const sum = (list: { clicks: number }[] = []) => list.reduce((total, item) => total + item.clicks, 0);
    for (const list of [stats?.series, stats?.countries, stats?.regions, stats?.devices, stats?.browsers, stats?.systems, stats?.sources]) {
      expect(sum(list)).toBe(12);
    }
    expect(stats?.visitorsPerDay).toBe(5);
    const all = await getAllStats(owner, 7);
    expect(sum(all.series)).toBe(all.clicks);
  });
});
