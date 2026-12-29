import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const background = vi.hoisted((): Promise<unknown>[] => []);
const reported = vi.hoisted((): unknown[] => []);
const redisState = vi.hoisted(() => ({ store: new Map<string, unknown>() }));

vi.mock("next/server", () => ({ after: (task: () => Promise<unknown>) => void background.push(task()) }));
vi.mock("next/cache", () => ({ io: async () => {}, revalidatePath: () => {} }));
vi.mock("@/lib/auth", () => ({ requireUserId: async () => "nobody" }));
vi.mock("@/lib/errors", () => ({ reportError: async (...args: unknown[]) => void reported.push(args) }));
vi.mock("@/lib/links/cache", () => ({ updateCache: async () => true, clearCacheLater: () => {} }));
vi.mock("@/lib/security/safe-browsing", () => ({ findThreat: async () => null }));
vi.mock("@/lib/redis", () => ({
  redisKey: (key: string) => key,
  redis: () => ({ get: async (key: string) => redisState.store.get(key) ?? null, set: async () => "OK" }),
}));
vi.mock("@/lib/security/rate-limit", () => ({
  allowed: async () => true,
  usedUp: async () => false,
  takeAll: async () => null,
  giveBack: async () => {},
  leftOf: async () => ({ left: 97, limit: 100 }),
}));
vi.mock("@/lib/admin/people", () => ({
  findPeople: async (ids: string[]) => new Map(ids.map((id) => [id, { id, email: `${id}@site.example`, isAdmin: false, joined: "" }])),
}));
const found = vi.hoisted(() => ({ ids: [] as string[] }));
vi.mock("@/lib/admin/queries", () => ({ PAGE: 25, searchUsers: async () => ({ users: found.ids.map((id) => ({ id })), total: found.ids.length }) }));

import { getAssistantOverview, getAssistantUser, listAssistantUsers } from "@/lib/admin/assistants";
import { db } from "@/lib/db";
import { hashKey, newKey } from "@/lib/keys/key";
import { withAccount } from "@/lib/mcp/gate";
import { answerMcp } from "@/lib/mcp/server";
import { appOf, readCall, readReply } from "@/lib/mcp/usage";

const USER = `test_${randomUUID()}`;
const OTHER = `test_${randomUUID()}`;
const secret = newKey();
const run = Math.random().toString(36).slice(2, 8);

async function send(method: string, params: object, agent = "claude-code/2.1.0 (cli)") {
  const reply = await withAccount(
    new Request("https://taptrail.test/api/mcp", {
      method: "POST",
      headers: {
        authorization: `Bearer ${secret}`,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "user-agent": agent,
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    }),
    answerMcp,
  );
  const text = await reply.text();
  await Promise.all(background.splice(0));
  return text;
}
const call = (name: string, args: object, agent?: string) => send("tools/call", { name, arguments: args }, agent);
const rows = () => db().assistantUse.findMany({ where: { ownerId: USER }, orderBy: { tool: "asc" } });

beforeAll(async () => {
  await db().user.createMany({ data: [{ id: USER }, { id: OTHER }] });
  await db().apiKey.createMany({
    data: [
      { ownerId: USER, name: "Laptop", hash: hashKey(secret), ending: secret.slice(-4) },
      { ownerId: OTHER, name: "Unused", hash: hashKey(newKey()), ending: "zzzz" },
    ],
  });
});
beforeEach(async () => {
  reported.length = 0;
  await db().assistantUse.deleteMany({ where: { ownerId: { in: [USER, OTHER] } } });
});
afterAll(async () => {
  await db().user.deleteMany({ where: { id: { in: [USER, OTHER] } } });
});

describe("counting", () => {
  it("adds up calls, results, links and sizes for each tool and day", async () => {
    const links = [{ url: `https://${run}-a.example.com/` }, { url: `https://${run}-b.example.com/` }];
    await call("shorten_link", { links });
    await call("shorten_link", { links: [{ url: "javascript:alert(1)" }] });
    // The same address again gives back the old link, which is not a new one.
    await call("shorten_link", { links: [links[0]] });
    await call("list_links", {});
    const [list, shorten] = await rows();
    expect(shorten).toMatchObject({ tool: "shorten_link", calls: 3, failed: 1, links: 2, app: "Claude Code" });
    expect(list).toMatchObject({ tool: "list_links", calls: 1, failed: 0, links: 0 });
    expect(Number(shorten.sent)).toBeGreaterThan(100);
    expect(Number(list.received)).toBeGreaterThan(200);
    expect(shorten.slowest).toBeLessThanOrEqual(Number(shorten.ms));
    expect(reported).toEqual([]);
  });

  it("counts calls that arrive at the same moment", async () => {
    await Promise.all(Array.from({ length: 8 }, () => call("find_links", { query: "nothing" })));
    await Promise.all(background.splice(0));
    expect((await rows())[0]).toMatchObject({ calls: 8 });
  });

  it("keeps connecting apart, and leaves out pings and tools that do not exist", async () => {
    await send("tools/list", {});
    await send("ping", {});
    await call("drop_everything", {});
    const all = await rows();
    expect(all.map(({ tool }) => tool)).toEqual(["connect"]);
    expect(Number(all[0].received)).toBeGreaterThan(3000);
  });

  it("stores nothing of what was asked", async () => {
    await call("find_links", { query: "my-secret-project" }, "my-secret-agent/1.0");
    const stored = JSON.stringify(await rows(), (_, value: unknown) => (typeof value === "bigint" ? Number(value) : value));
    expect(stored).not.toContain("secret");
    expect(stored).toContain("Other app");
  });

  it("still answers when the count cannot be saved", async () => {
    const save = vi.spyOn(db(), "$executeRaw").mockRejectedValue(new Error("down"));
    expect(await call("list_links", {})).toContain("links");
    save.mockRestore();
    expect(reported).toHaveLength(1);
  });

  it("reads messages of every shape", () => {
    expect(readCall("not json")).toBeNull();
    expect(readCall("null")).toBeNull();
    expect(readCall('{"method":"tools/call"}')).toBeNull();
    expect(readCall('{"method":"tools/call","params":{"name":"constructor"}}')).toBeNull();
    const reply = { result: { content: [{ type: "image", data: "x".repeat(9000) }, { type: "text", text: "data: tricky" }] } };
    const wanted = { received: 12, failed: false, links: 0 };
    expect(readReply("get_qr_code", JSON.stringify(reply))).toEqual(wanted);
    expect(readReply("get_qr_code", `event: message\ndata: ${JSON.stringify(reply)}\n\n`)).toEqual(wanted);
    expect(readReply("list_links", '{"error":{"code":-1}}')).toMatchObject({ failed: true });
    expect([appOf("Claude-User"), appOf(null), appOf("<script>")]).toEqual(["Claude app", "Other app", "Other app"]);
  });
});

describe("what admins see", () => {
  it("shows a person their own numbers only", async () => {
    await call("list_links", {});
    await send("tools/list", {});
    const mine = await getAssistantUser(USER, 30);
    expect(mine).toMatchObject({ now: { calls: 1, failed: 0 }, left: { left: 97, limit: 100 }, blocked: false });
    expect(mine?.now.read).toBeGreaterThan(700);
    expect(mine?.series).toHaveLength(30);
    expect(mine?.series.at(-1)).toMatchObject({ clicks: 1, visitors: 1 });
    expect(mine?.keys).toHaveLength(1);
    expect(mine?.keys[0]).toMatchObject({ name: "Laptop", app: "Claude Code", calls: 1, ending: secret.slice(-4) });
    expect(JSON.stringify(mine)).not.toContain(hashKey(secret));
    expect((await getAssistantUser(OTHER, 30))?.now.calls).toBe(0);
    expect(await getAssistantUser("user_unknown", 30)).toBeNull();
  });

  it("compares with the period before, and leaves out older days", async () => {
    const key = await db().apiKey.findFirstOrThrow({ where: { ownerId: USER } });
    const ago = (days: number) => new Date(Date.now() - days * 86_400_000);
    await db().assistantUse.createMany({
      data: [[0, 5], [6, 3], [7, 20], [13, 1], [14, 400]].map(([days, calls]) => ({ keyId: key.id, ownerId: USER, day: ago(days), tool: "find_links", app: "Cursor", calls, sent: 4 * calls })),
    });
    const week = await getAssistantUser(USER, 7);
    expect(week).toMatchObject({ now: { calls: 8, written: 8 }, before: { calls: 21 }, apps: [{ app: "Cursor", calls: 8 }] });
  });

  it("lists people by use, also those who never used their key", async () => {
    await call("list_links", {});
    found.ids = [USER, OTHER];
    const { users, more } = await listAssistantUsers(30, "test", 1);
    expect(users.map(({ id, calls, keys }) => [id, calls, keys])).toEqual([[USER, 1, 1], [OTHER, 0, 1]]);
    expect(more).toBe(false);
    found.ids = [];
    expect((await listAssistantUsers(30, "nobody", 1)).users).toEqual([]);
    expect((await listAssistantUsers(30, "", 1)).users.length).toBeGreaterThan(0);
  });

  it("adds everyone up in the overview", async () => {
    const key = await db().apiKey.findFirstOrThrow({ where: { ownerId: USER } });
    const before = await getAssistantOverview(7);
    await db().assistantUse.create({
      data: { keyId: key.id, ownerId: USER, day: new Date(), tool: "find_links", app: "Cursor", calls: 1_000_000 },
    });
    const after = await getAssistantOverview(7);
    // Other test files make a few calls of their own at the same time.
    expect(Math.round((after.now.calls - before.now.calls) / 1000)).toBe(1000);
    expect(after.keys.people).toBeGreaterThanOrEqual(2);
  });
});
