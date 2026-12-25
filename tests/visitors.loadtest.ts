import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { afterAll, beforeAll, expect, it } from "vitest";
import { db } from "@/lib/db";
import { randomCode } from "@/lib/links/code";

// Runs against a server on this computer only: `npm run build`, `npm start`, `npm run test:load`.
const SERVER = `http://localhost:${process.env.PORT ?? 3000}`;
const AGENT = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36";
const VISITORS = 500;
const owner = `test_${randomUUID()}`;
type Link = { id: string; code: string };

const make = (data: object = {}): Promise<Link> =>
  db().link.create({
    data: { ownerId: owner, code: randomCode(), destination: "https://example.com/", ...data },
    select: { id: true, code: true },
  });

/** Opens links all at once, one per visitor, and says how long the answers took. */
async function rush(name: string, count: number, link: (visitor: number) => Link, ip = (visitor: number) => `10.1.${visitor >> 8}.${visitor & 255}`) {
  const replies = await Promise.all(
    Array.from({ length: count }, async (_, visitor) => {
      const start = performance.now();
      const reply = await fetch(`${SERVER}/${link(visitor).code}`, {
        redirect: "manual",
        headers: { "user-agent": AGENT, "x-vercel-forwarded-for": ip(visitor), "x-vercel-ip-country": "IN" },
      });
      await reply.arrayBuffer();
      return { status: reply.status, ms: performance.now() - start };
    }),
  );
  const times = replies.map((reply) => reply.ms).sort((a, b) => a - b);
  const at = (share: number) => Math.round(times[Math.min(times.length - 1, Math.floor(times.length * share))]);
  console.log(`${name}: half within ${at(0.5)} ms, 95% within ${at(0.95)} ms, slowest ${at(1)} ms`);
  return (status: number) => replies.filter((reply) => reply.status === status).length;
}

async function counts(links: Link[]) {
  const linkId = { in: links.map((link) => link.id) };
  const [total, rows, days] = await Promise.all([
    db().link.aggregate({ where: { id: linkId }, _sum: { totalClicks: true } }),
    db().click.count({ where: { linkId, trafficType: "HUMAN" } }),
    db().dailyStat.aggregate({ where: { linkId }, _sum: { clicks: true, visitors: true, skipped: true } }),
  ]);
  return { total: total._sum.totalClicks, rows, days: days._sum.clicks, visitors: days._sum.visitors, skipped: days._sum.skipped };
}

/** Clicks are saved after the answer, so this waits until the numbers arrive. */
async function saved(links: Link[], expected: Awaited<ReturnType<typeof counts>>) {
  const start = performance.now();
  await expect.poll(() => counts(links), { timeout: 60_000, interval: 500 }).toEqual(expected);
  console.log(`  all saved ${Math.round(performance.now() - start)} ms after the last answer`);
  // Nothing may arrive late and be added on top.
  await wait(2000);
  expect(await counts(links)).toEqual(expected);
}

beforeAll(async () => {
  await db().user.create({ data: { id: owner } });
  const link = await make();
  await rush("Warm-up", 5, () => link);
});
afterAll(async () => {
  await db().user.delete({ where: { id: owner } });
  await db().$disconnect();
});

it("500 visitors at once on one link", async () => {
  const link = await make();
  const answered = await rush("One link", VISITORS, () => link);
  expect(answered(302)).toBe(VISITORS);
  await saved([link], { total: VISITORS, rows: VISITORS, days: VISITORS, visitors: VISITORS, skipped: 0 });
});

it("500 visitors at once on 100 links", async () => {
  const links = await Promise.all(Array.from({ length: 100 }, () => make()));
  const answered = await rush("100 links", VISITORS, (visitor) => links[visitor % 100]);
  expect(answered(302)).toBe(VISITORS);
  await saved(links, { total: VISITORS, rows: VISITORS, days: VISITORS, visitors: VISITORS, skipped: 0 });
});

it("500 visitors on a link with a limit of 100", async () => {
  const link = await make({ clickLimit: 100 });
  const answered = await rush("Limit of 100", VISITORS, () => link);
  expect([answered(302), answered(410)]).toEqual([100, VISITORS - 100]);
  await saved([link], { total: 100, rows: 100, days: 100, visitors: 100, skipped: 0 });
});

it("300 people on one network, with the same phone", async () => {
  const link = await make();
  const answered = await rush("One network", 300, () => link, () => "10.9.9.9");
  expect(answered(302)).toBe(300);
  await saved([link], { total: 300, rows: 300, days: 300, visitors: 1, skipped: 0 });
});
