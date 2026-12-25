import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Limits are tested by their own library; here every click must reach Postgres.
vi.mock("@/lib/security/rate-limit", () => ({ allowed: async () => true }));

import { recordClick, type ClickInput } from "@/lib/clicks/record";
import { db } from "@/lib/db";
import { randomCode } from "@/lib/links/code";
import { getOwnLink } from "@/lib/links/queries";
import { getStats } from "@/lib/stats/queries";

const owner = `test_${randomUUID()}`;
let linkId = "";

const click = (part: Partial<ClickInput> = {}): ClickInput => ({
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

beforeAll(async () => {
  await db().user.create({ data: { id: owner } });
  const link = await db().link.create({
    data: { ownerId: owner, code: randomCode(), destination: "https://example.com/" },
  });
  linkId = link.id;
});

afterAll(async () => {
  await db().user.delete({ where: { id: owner } });
  await db().$disconnect();
});

describe("recording clicks", () => {
  it("counts 40 parallel clicks from 4 visitors exactly", async () => {
    await Promise.all(
      Array.from({ length: 40 }, (_, i) =>
        recordClick(
          click({
            ip: `203.0.113.${i % 4}`,
            device: i % 2 ? "MOBILE" : "DESKTOP",
            referrerHost: i % 4 === 0 ? "news.example" : null,
          }),
        ),
      ),
    );
    const stats = await getStats(owner, linkId, 7);
    const link = await getOwnLink(owner, linkId);
    expect(link?.totalClicks).toBe(40);
    expect(stats?.clicks).toBe(40);
    expect(stats?.visitorsPerDay).toBe(4);
    expect(stats?.countries).toEqual([{ label: "India", clicks: 40 }]);
    expect(stats?.devices.map((d) => d.clicks)).toEqual([20, 20]);
    expect(stats?.referrers).toEqual([
      { label: "Direct or unknown", clicks: 30 },
      { label: "news.example", clicks: 10 },
    ]);
  });

  it("stores bots, previews, HEAD and prefetch without counting them", async () => {
    for (const traffic of ["BOT", "PREVIEW", "HEAD", "PREFETCH"] as const) {
      await recordClick(click({ traffic, ip: "198.51.100.9" }));
    }
    const stats = await getStats(owner, linkId, 7);
    expect(stats?.clicks).toBe(40);
    expect(stats?.visitorsPerDay).toBe(4);
    expect(stats?.countries).toEqual([{ label: "India", clicks: 40 }]);
    expect(await db().click.count({ where: { linkId, trafficType: { not: "HUMAN" } } })).toBe(4);
  });

  it("stores no IP address", async () => {
    const rows = await db().dailyVisitor.findMany({ where: { linkId } });
    expect(rows.every((row) => /^[\w-]{43}$/.test(row.visitorHash))).toBe(true);
    expect(JSON.stringify(rows)).not.toContain("203.0.113");
  });

  it("hides a link from everyone but its owner", async () => {
    expect(await getOwnLink("someone_else", linkId)).toBeNull();
    expect(await getStats("someone_else", linkId, 7)).toBeNull();
    expect(await getOwnLink(owner, "not-a-uuid")).toBeNull();
  });
});
