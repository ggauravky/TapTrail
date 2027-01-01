import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it, vi } from "vitest";

const who = vi.hoisted(() => ({ id: "" }));
const google = vi.hoisted(() => ({ threat: null as string | null, asked: [] as string[] }));
vi.mock("next/cache", () => ({ io: async () => {}, revalidatePath: () => {} }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw Object.assign(new Error(`redirect ${to}`), { digest: "NEXT_REDIRECT" });
  },
  unstable_rethrow: (error: { digest?: string }) => {
    if (error.digest) throw error;
  },
}));
vi.mock("@/lib/auth", () => ({ requireUserId: async () => who.id }));
vi.mock("@/lib/security/turnstile", () => ({ verifyTurnstile: async () => true }));
vi.mock("@/lib/security/rate-limit", () => ({ allowed: async () => true, usedUp: async () => false, takeAll: async () => null, forget: async () => {} }));
vi.mock("@/lib/links/cache", () => ({ updateCache: async () => true }));
vi.mock("@/lib/security/safe-browsing", () => ({
  findThreat: async (address: string) => {
    google.asked.push(address);
    return google.threat;
  },
}));

import { db } from "@/lib/db";
import { createLink, updateLink } from "@/lib/links/actions";
import { randomCode } from "@/lib/links/code";

const form = (destination: string) => {
  const data = new FormData();
  data.set("destination", destination);
  return data;
};
const saved = () => db().link.findMany({ where: { ownerId: who.id }, select: { id: true, destination: true, clickLimit: true } });

beforeAll(async () => {
  who.id = `test_${randomUUID()}`;
  await db().user.create({ data: { id: who.id } });
});
afterAll(async () => {
  await db().user.delete({ where: { id: who.id } });
  await db().$disconnect();
});

it("stops a new link to a listed address, and allows it when Google finds nothing", async () => {
  google.threat = "SOCIAL_ENGINEERING";
  const refused = await createLink({}, form("https://example.com/bad"));
  expect(refused.threat).toBe("SOCIAL_ENGINEERING");
  expect(refused.errors?.destination).toMatch(/may be a phishing page/);
  expect(await saved()).toEqual([]);
  google.threat = null;
  await expect(createLink({}, form("https://example.com/good"))).rejects.toThrow("redirect /dashboard/links/");
  expect(await saved()).toHaveLength(1);
});

it("checks a changed address, but not when only other settings change", async () => {
  const link = await db().link.create({ data: { ownerId: who.id, code: randomCode(), destination: "https://example.com/first" } });
  google.threat = "MALWARE";
  google.asked = [];
  const refused = await updateLink(link.id, {}, form("https://example.com/second"));
  expect(refused).toMatchObject({ threat: "MALWARE" });
  expect(refused.ok).toBeUndefined();
  const other = form("https://example.com/first");
  other.set("clickLimit", "7");
  expect((await updateLink(link.id, {}, other)).ok).toBe(true);
  expect(google.asked).toEqual(["https://example.com/second"]);
  expect((await saved()).find(({ id }) => id === link.id)).toMatchObject({ destination: "https://example.com/first", clickLimit: 7 });
});

it("does not ask Google about addresses that are refused anyway", async () => {
  google.asked = [];
  await createLink({}, form("https://paypal-login.com/"));
  await createLink({}, form("not an address"));
  expect(google.asked).toEqual([]);
});

// The step for people in docs/custom-domain.md.
it("keeps links and clicks when a person gets a new ID", async () => {
  const link = await db().link.findFirstOrThrow({ where: { ownerId: who.id } });
  await db().click.create({ data: { linkId: link.id, trafficType: "HUMAN", device: "MOBILE" } });
  const before = await saved();
  const next = `test_${randomUUID()}`;
  await db().$executeRaw`UPDATE "User" SET "id" = ${next} WHERE "id" = ${who.id}`;
  who.id = next;
  expect(await saved()).toHaveLength(before.length);
  expect(await db().click.count({ where: { linkId: link.id } })).toBe(1);
});
