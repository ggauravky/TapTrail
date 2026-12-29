import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const who = vi.hoisted(() => ({ id: "" }));
const limits = vi.hoisted(() => ({ blocked: new Set<string>(), down: false, asked: [] as [string, string][] }));
const checked = vi.hoisted(() => ({ human: true }));
const background = vi.hoisted((): Promise<unknown>[] => []);
const reported = vi.hoisted((): unknown[] => []);

vi.mock("next/server", () => ({ after: (task: () => Promise<unknown>) => void background.push(task()) }));
vi.mock("next/cache", () => ({ io: async () => {}, revalidatePath: () => {} }));
vi.mock("@/lib/auth", () => ({ requireUserId: async () => who.id }));
vi.mock("@/lib/errors", () => ({ reportError: async (...args: unknown[]) => void reported.push(args) }));
vi.mock("@/lib/security/turnstile", () => ({ verifyTurnstile: async () => checked.human }));
vi.mock("@/lib/security/rate-limit", () => ({
  allowed: async (rule: string, key: string) => {
    if (limits.down) throw new Error("Redis is down");
    limits.asked.push([rule, key]);
    return !limits.blocked.has(rule);
  },
}));

import { db } from "@/lib/db";
import { createKey, revokeKey } from "@/lib/keys/actions";
import type { Caller } from "@/lib/keys/caller";
import { hashKey, newKey } from "@/lib/keys/key";
import { KEYS_MAX } from "@/lib/keys/limits";
import { listKeys } from "@/lib/keys/queries";
import { withAccount } from "@/lib/mcp/gate";
import { answerMcp } from "@/lib/mcp/server";

const OWNER = `test_${randomUUID()}`;
const OTHER = `test_${randomUUID()}`;
const GONE = `test_${randomUUID()}`;
const everyone = [OWNER, OTHER, GONE];

const form = (name: string) => {
  const data = new FormData();
  data.set("name", name);
  return data;
};
async function make(id: string, name = "Laptop"): Promise<string> {
  who.id = id;
  const { key } = await createKey({}, form(name));
  if (!key) throw new Error("no key");
  return key;
}
const message = { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} };
const post = (key: string | null, body: BodyInit = JSON.stringify(message), headers: Record<string, string> = {}) =>
  new Request("https://taptrail.test/api/mcp", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...(key ? { authorization: `Bearer ${key}` } : {}),
      ...headers,
    },
    body,
  });
/** Who the gate lets in, or the status of its refusal. */
async function enter(request: Request): Promise<Caller | number> {
  let caller: Caller | undefined;
  const reply = await withAccount(request, async (_, found) => {
    caller = found;
    return new Response("ok");
  });
  return caller ?? reply.status;
}

beforeAll(async () => {
  await db().user.createMany({ data: everyone.map((id) => ({ id })) });
});
beforeEach(() => {
  who.id = OWNER;
  limits.blocked.clear();
  limits.down = false;
  limits.asked.length = 0;
  checked.human = true;
  reported.length = 0;
});
afterAll(async () => {
  await Promise.all(background);
  await db().user.deleteMany({ where: { id: { in: everyone } } });
});

describe("making and revoking keys", () => {
  it("shows the key once and stores only its hash and last characters", async () => {
    const key = await make(OWNER, "  My   laptop ");
    const row = await db().apiKey.findUniqueOrThrow({ where: { hash: hashKey(key) } });
    expect(row).toMatchObject({ ownerId: OWNER, name: "My laptop", ending: key.slice(-4), revokedAt: null });
    expect(JSON.stringify(row)).not.toContain(key.slice(0, -4));
    const listed = JSON.stringify(await listKeys(OWNER));
    expect(listed).not.toContain(row.hash);
    expect(listed).not.toContain(key);
  });

  it("asks for a name", async () => {
    for (const name of ["", "   ", "x".repeat(41)]) {
      const reply = await createKey({}, form(name));
      expect(reply.key).toBeUndefined();
      expect(reply.error).toContain("name");
    }
  });

  it("allows fewer keys without the browser check", async () => {
    checked.human = false;
    limits.blocked.add("uncheckedKeyDay");
    expect((await createKey({}, form("x"))).message).toContain("browser check");
  });

  it("makes no key while the limits cannot be checked", async () => {
    limits.down = true;
    expect((await createKey({}, form("x"))).key).toBeUndefined();
  });

  it("stops at the limit, also when many forms arrive at once", async () => {
    who.id = OTHER;
    const replies = await Promise.all(Array.from({ length: KEYS_MAX + 4 }, (_, i) => createKey({}, form(`Key ${i}`))));
    expect(replies.filter(({ key }) => key)).toHaveLength(KEYS_MAX);
    expect(await listKeys(OTHER)).toHaveLength(KEYS_MAX);
  });

  it("does not list or revoke the key of someone else", async () => {
    const key = await make(OWNER, "Mine");
    const { id } = await db().apiKey.findUniqueOrThrow({ where: { hash: hashKey(key) } });
    who.id = OTHER;
    await revokeKey(id);
    expect((await listKeys(OTHER)).map((item) => item.id)).not.toContain(id);
    expect(await enter(post(key))).toMatchObject({ userId: OWNER, keyId: id });
  });

  it("revokes at once, keeps the row, and works even when the limits are down", async () => {
    const key = await make(OWNER);
    const { id } = await db().apiKey.findUniqueOrThrow({ where: { hash: hashKey(key) } });
    expect(await enter(post(key))).toMatchObject({ keyId: id });
    limits.down = true;
    expect(await revokeKey(id)).toMatchObject({ ok: true });
    limits.down = false;
    expect(await enter(post(key))).toBe(401);
    expect((await db().apiKey.findUniqueOrThrow({ where: { id } })).revokedAt).toBeInstanceOf(Date);
    expect(await revokeKey("not-an-id")).toMatchObject({ message: "This key was not found." });
  });
});

describe("the gate", () => {
  let key: string;
  beforeAll(async () => {
    key = await make(OWNER, "Gate");
  });

  it("knows whose key it is and never passes the key on", async () => {
    let seen = "";
    await withAccount(post(key, undefined, { cookie: "__session=secret" }), async (request) => {
      seen = JSON.stringify([...request.headers]) + (await request.text());
      return new Response("ok");
    });
    expect(seen).toContain("tools/list");
    expect(seen).not.toContain(key);
    expect(seen).not.toContain("__session");
  });

  it("refuses missing, unknown and malformed keys", async () => {
    expect(await enter(post(null))).toBe(401);
    expect(await enter(post(newKey()))).toBe(401);
    expect(await enter(post("' OR 1=1 --"))).toBe(401);
    expect(limits.asked.every(([rule]) => rule === "wrongKey")).toBe(true);
  });

  it("counts wrong keys per network without the address, and never holds up a good key", async () => {
    limits.blocked.add("wrongKey");
    const from = { "x-vercel-forwarded-for": "203.0.113.9" };
    expect(await enter(post(newKey(), undefined, from))).toBe(429);
    expect(JSON.stringify(limits.asked)).not.toContain("203.0.113.9");
    expect(await enter(post(key, undefined, from))).toMatchObject({ userId: OWNER });
  });

  it("limits each key on its own", async () => {
    const { id } = await db().apiKey.findUniqueOrThrow({ where: { hash: hashKey(key) } });
    limits.blocked.add("mcp");
    const reply = await withAccount(post(key), async () => new Response("ok"));
    expect(reply.status).toBe(429);
    expect(reply.headers.get("retry-after")).toBe("60");
    expect(limits.asked).toEqual([["mcp", id]]);
  });

  it("lets nobody in while the limits cannot be checked, and says no details", async () => {
    limits.down = true;
    const reply = await withAccount(post(key), async () => new Response("ok"));
    expect(reply.status).toBe(500);
    expect(await reply.text()).not.toContain("Redis");
    expect(reported).toHaveLength(1);
    expect(String(reported)).not.toContain(key);
  });

  it("refuses other websites, long messages and several calls in one", async () => {
    const evil = { origin: "https://evil.example" };
    expect(await enter(post(key, undefined, evil))).toBe(403);
    expect(await enter(post(key, undefined, { origin: "null" }))).toBe(403);
    expect(await enter(post(key, "x".repeat(65 * 1024)))).toBe(413);
    expect(await enter(post(key, JSON.stringify([message, message])))).toBe(400);
  });

  it("stops the keys of blocked and deleted accounts", async () => {
    const theirs = await make(GONE);
    await db().user.update({ where: { id: GONE }, data: { blockedAt: new Date() } });
    expect(await enter(post(theirs))).toBe(403);
    expect((await createKey({}, form("again"))).message).toContain("blocked");
    await db().user.update({ where: { id: GONE }, data: { blockedAt: null, deletedAt: new Date() } });
    expect(await enter(post(theirs))).toBe(401);
  });

  it("notes the last use, but not for every request", async () => {
    const fresh = await make(OWNER, "Used");
    const used = async () => {
      await Promise.all(background);
      return (await db().apiKey.findUniqueOrThrow({ where: { hash: hashKey(fresh) } })).lastUsedAt;
    };
    expect(await used()).toBeNull();
    await enter(post(fresh));
    const first = await used();
    expect(first).toBeInstanceOf(Date);
    await enter(post(fresh));
    expect(await used()).toEqual(first);
  });

  it("reaches the MCP server", async () => {
    const reply = await withAccount(post(key), answerMcp);
    expect(reply.status).toBe(200);
    expect(reply.headers.get("cache-control")).toBe("private, no-store");
    expect(await reply.text()).toContain('"tools"');
  });
});
