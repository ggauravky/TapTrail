import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const who = vi.hoisted(() => ({ id: "", space: "" }));
const tag = vi.hoisted(() => Math.random().toString(36).slice(2, 10).replaceAll(/[^a-z0-9]/g, "x"));

vi.mock("next/server", () => ({ after: (task: () => Promise<unknown>) => void task() }));
vi.mock("next/cache", () => ({ io: async () => {}, revalidatePath: () => {} }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(who.space ? { cookie: `space=${who.space}` } : {}) }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw Object.assign(new Error(`redirect ${to}`), { digest: "NEXT_REDIRECT" });
  },
  unstable_rethrow: (error: { digest?: string }) => {
    if (error.digest) throw error;
  },
}));
vi.mock("@/lib/auth", () => ({ requireUserId: async () => who.id, currentUserId: async () => who.id || null }));
vi.mock("@/lib/security/turnstile", () => ({ verifyTurnstile: async () => true }));
vi.mock("@/lib/security/rate-limit", () => ({ allowed: async () => true, usedUp: async () => false, takeAll: async () => null, forget: async () => {} }));
vi.mock("@/lib/links/cache", () => ({ updateCache: async () => true }));

import { GET as exportFile } from "@/app/api/export/route";
import { findLinks, removeCampaign, saveCampaign } from "@/lib/campaigns/actions";
import { campaignLinks, campaignStats, compareCampaigns, ownCampaign } from "@/lib/campaigns/queries";
import { db } from "@/lib/db";
import { createLink, moveLinks, updateLink } from "@/lib/links/actions";
import { everything } from "@/lib/links/list";
import { linksPage } from "@/lib/links/queries";

const ids = { MAYA: `test_camp_maya_${tag}`, EVE: `test_camp_eve_${tag}` };
const all = Object.values(ids);
const TODAY = new Date(new Date().toISOString().slice(0, 10));
const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
};
const campaign = async (name: string) => {
  const reply = await saveCampaign(null, {}, form({ name }));
  expect(reply.ok).toBe(true);
  return reply.id!;
};
const today = TODAY.toISOString().slice(0, 10);
const days = `from=${today}&to=${today}`;
let count = 0;
async function link(ownerId: string, clicks: { source: string | null; times: number }[] = []) {
  const { id, code } = await db().link.create({ data: { ownerId, code: `c${tag}${++count}`, destination: `https://example.com/${count}`, host: "example.com" } });
  const total = clicks.reduce((sum, { times }) => sum + times, 0);
  if (total) {
    await db().dailyStat.create({ data: { linkId: id, day: TODAY, clicks: total, visitors: total } });
    await db().click.createMany({
      data: clicks.flatMap(({ source, times }) => Array.from({ length: times }, () => ({ linkId: id, trafficType: "HUMAN" as const, device: "MOBILE" as const, country: "IN", source }))),
    });
  }
  return { id, code };
}

beforeAll(() => db().user.createMany({ data: all.map((id) => ({ id })) }));
afterAll(async () => {
  await db().link.deleteMany({ where: { ownerId: { in: all } } });
  await db().campaign.deleteMany({ where: { ownerId: { in: all } } });
  await db().user.deleteMany({ where: { id: { in: all } } });
});

describe("campaigns", () => {
  it("need a name, and keep a note", async () => {
    who.id = ids.MAYA;
    expect((await saveCampaign(null, {}, form({ name: "  " }))).errors?.name).toBeTruthy();
    expect((await saveCampaign(null, {}, form({ name: "x".repeat(61) }))).errors?.name).toBeTruthy();
    const id = await campaign("Spring");
    expect((await saveCampaign(id, {}, form({ name: "Spring fair", note: "  two\nlines " }))).ok).toBe(true);
    expect(await ownCampaign(ids.MAYA, id)).toMatchObject({ name: "Spring fair", note: "two lines" });
  });

  it("are made once when the same form arrives twice at once", async () => {
    who.id = ids.MAYA;
    const requestKey = randomUUID();
    const replies = await Promise.all([1, 2].map(() => saveCampaign(null, {}, form({ name: "Twice", requestKey }))));
    expect(replies.every((reply) => reply.ok)).toBe(true);
    expect(new Set(replies.map((reply) => reply.id)).size).toBe(1);
  });

  it("compare clicks, also those from before a link joined, and leave out deleted links", async () => {
    who.id = ids.MAYA;
    const [a, b] = [await campaign("Poster"), await campaign("Online")];
    const [one, two, three, gone] = [
      await link(ids.MAYA, [{ source: "qr", times: 5 }, { source: null, times: 1 }]),
      await link(ids.MAYA, [{ source: "qr", times: 2 }]),
      await link(ids.MAYA, [{ source: "instagram", times: 3 }]),
      await link(ids.MAYA, [{ source: "qr", times: 9 }]),
    ];
    expect((await moveLinks([one.id, two.id, gone.id], 3, a)).ok).toBe(true);
    expect((await moveLinks([three.id], 1, b)).ok).toBe(true);
    await db().link.update({ where: { id: gone.id }, data: { deletedAt: new Date() } });
    const rows = await compareCampaigns(ids.MAYA, 30);
    expect(rows.find((row) => row.id === a)).toMatchObject({ links: 2, clicks: 8, visitors: 8, source: "QR code" });
    expect(rows.find((row) => row.id === b)).toMatchObject({ links: 1, clicks: 3, source: "Instagram" });
    expect((await campaignLinks(ids.MAYA, a, 30)).map((row) => [row.code, row.clicks])).toEqual([[one.code, 6], [two.code, 2]]);
    expect(JSON.stringify(await campaignStats(ids.MAYA, a, 30))).toContain("QR code");

    // A link is in one campaign at most, and takes its clicks along.
    await moveLinks([one.id], 1, b);
    const after = await compareCampaigns(ids.MAYA, 30);
    expect(after.find((row) => row.id === a)?.clicks).toBe(2);
    expect(after.find((row) => row.id === b)?.clicks).toBe(9);

    const file = await exportFile(new Request(`http://localhost/api/export?rows=campaigns&${days}`));
    const csv = await file.text();
    expect(file.status).toBe(200);
    expect(csv).toContain("Poster");
    expect(csv).toContain("Online");
    const clicks = await (await exportFile(new Request(`http://localhost/api/export?rows=clicks&${days}&campaign=${b}`))).text();
    expect(clicks).toContain(one.code);
    expect(clicks).not.toContain(two.code);
  });

  it("filter the list, and can be chosen with a new link and changed later", async () => {
    who.id = ids.MAYA;
    const [a, b] = [await campaign("New ones"), await campaign("Others")];
    const reply = await createLink({}, form({ destination: "https://example.com/new", alias: `n${tag}`, campaignId: a })).catch((error: Error) => error);
    expect(reply).toBeTruthy();
    const made = await db().link.findFirstOrThrow({ where: { code: `n${tag}` } });
    expect(made.campaignId).toBe(a);
    expect((await linksPage(ids.MAYA, { ...everything, campaign: a })).links.map((row) => row.code)).toEqual([`n${tag}`]);
    await updateLink(made.id, {}, form({ destination: "https://example.com/new", alias: `n${tag}`, campaignId: b }));
    expect((await db().link.findUniqueOrThrow({ where: { id: made.id } })).campaignId).toBe(b);
    // A form without the field, as an open tab of the version before sends it, changes nothing.
    await updateLink(made.id, {}, form({ destination: "https://example.com/new", alias: `n${tag}` }));
    expect((await db().link.findUniqueOrThrow({ where: { id: made.id } })).campaignId).toBe(b);
  });

  it("belong only to their owner", async () => {
    who.id = ids.MAYA;
    const mine = await campaign("Mine");
    const { id: myLink } = await link(ids.MAYA);
    who.id = ids.EVE;
    const { id: eveLink } = await link(ids.EVE);
    expect((await saveCampaign(mine, {}, form({ name: "Stolen" }))).ok).toBeFalsy();
    expect((await moveLinks([eveLink], 1, mine)).ok).toBeFalsy();
    expect((await findLinks(mine, "")).links).toBeUndefined();
    const own = await campaign("Eve");
    await moveLinks([myLink], 1, own);
    await removeCampaign(mine).catch(() => {});
    expect(await ownCampaign(ids.EVE, mine)).toBeNull();
    expect(await ownCampaign(ids.MAYA, mine)).toMatchObject({ name: "Mine" });
    expect((await db().link.findUniqueOrThrow({ where: { id: myLink } })).campaignId).toBeNull();
    expect((await db().link.findUniqueOrThrow({ where: { id: eveLink } })).campaignId).toBeNull();
    const reply = await createLink({}, form({ destination: "https://example.com/x", alias: `e${tag}`, campaignId: mine })).catch(() => null);
    expect((await db().link.findFirst({ where: { code: `e${tag}` } }))?.campaignId ?? null).toBeNull();
    expect(JSON.stringify(reply)).not.toContain("Mine");
  });

  it("can be removed without changing a link", async () => {
    who.id = ids.MAYA;
    const id = await campaign("Short");
    const { id: linkId } = await link(ids.MAYA, [{ source: null, times: 4 }]);
    await moveLinks([linkId], 1, id);
    await expect(removeCampaign(id)).rejects.toThrow("redirect /dashboard/campaigns");
    expect(await ownCampaign(ids.MAYA, id)).toBeNull();
    expect((await compareCampaigns(ids.MAYA, 30)).some((row) => row.id === id)).toBe(false);
    const kept = await db().link.findUniqueOrThrow({ where: { id: linkId } });
    expect([kept.deletedAt, kept.disabledAt]).toEqual([null, null]);
    expect((await linksPage(ids.MAYA, { ...everything, q: kept.code })).links[0].campaign).toBeNull();
    expect(await db().campaign.count({ where: { id } })).toBe(1);
  });
});
