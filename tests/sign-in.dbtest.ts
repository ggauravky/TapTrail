import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { jwks, makeToken, PUBLISHABLE_KEY, stranger } from "./token-kit";

const who = vi.hoisted(() => ({ id: "" }));
const limits = vi.hoisted(() => ({ blocked: new Set<string>(), asked: [] as [string, string][] }));
const background = vi.hoisted((): Promise<unknown>[] => []);
const reported = vi.hoisted((): unknown[] => []);
const names = vi.hoisted(() => ({ list: [] as { clientId: string; name: string }[], down: false, wait: Promise.resolve() }));

vi.mock("@/lib/admin/people", () => ({ findPeople: async () => new Map() }));
vi.mock("next/server", () => ({ after: (task: () => Promise<unknown>) => void background.push(task()) }));
vi.mock("next/cache", () => ({ io: async () => {}, revalidatePath: () => {}, updateTag: () => {}, revalidateTag: () => {} }));
vi.mock("@/lib/auth", () => ({ requireUserId: async () => who.id }));
vi.mock("@/lib/errors", () => ({ reportError: async (...args: unknown[]) => void reported.push(args) }));
vi.mock("@/lib/activity", () => ({ markActive: () => {} }));
vi.mock("@/lib/security/turnstile", () => ({ verifyTurnstile: async () => true }));
vi.mock("@/lib/security/rate-limit", () => ({
  allowed: async (rule: string, key: string) => {
    limits.asked.push([rule, key]);
    return !limits.blocked.has(rule);
  },
  leftOf: async () => 100,
}));
vi.mock("@clerk/nextjs/server", () => ({
  clerkClient: async () => ({
    oauthApplications: {
      list: async () => {
        await names.wait;
        if (names.down) throw new Error("Clerk is down");
        return { data: names.list };
      },
    },
  }),
}));

import { appUrl } from "@/lib/app-url";
import { getAssistantUser } from "@/lib/admin/assistants";
import { db } from "@/lib/db";
import { createKey, revokeKey, setConnected } from "@/lib/keys/actions";
import type { Caller } from "@/lib/keys/caller";
import { hashConnection } from "@/lib/keys/connection";
import { CONNECTIONS_MAX, KEYS_MAX } from "@/lib/keys/limits";
import { listConnections, listKeys } from "@/lib/keys/queries";
import { withAccount } from "@/lib/mcp/gate";
import { answerMcp } from "@/lib/mcp/server";
import { needs } from "@/lib/mcp/scopes";

const run = randomUUID().slice(0, 8);
const OWNER = `user_test_${run}_a`;
const OTHER = `user_test_${run}_b`;
const NEW = `user_test_${run}_new`;
const MANY = `user_test_${run}_many`;
const BLOCKED = `user_test_${run}_blocked`;
const GONE = `user_test_${run}_gone`;
const everyone = [OWNER, OTHER, NEW, MANY, BLOCKED, GONE];
const RESOURCE = `${appUrl()}/api/mcp`;
const code = (name: string) => `t${run}${name}`;

const token = (sub: string, claims: Record<string, unknown> = {}) => makeToken(RESOURCE, { claims: { sub, client_id: "app_1", ...claims } });
const rpc = (method: string, params: unknown = {}) => ({ jsonrpc: "2.0", id: 1, method, params });
const post = (bearer: string | null, body: unknown = rpc("tools/list"), headers: Record<string, string> = {}) =>
  new Request(RESOURCE, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
      ...headers,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
/** Who the gate lets in, or its refusal. */
async function enter(request: Request): Promise<Caller | Response> {
  let caller: Caller | undefined;
  const reply = await withAccount(request, async (_, found) => {
    caller = found;
    return new Response("{}");
  });
  return caller ?? reply;
}
const status = async (request: Request) => {
  const found = await enter(request);
  return found instanceof Response ? found.status : 200;
};
/** A whole request, through the real server and tools. */
async function use(bearer: string, name: string, input: unknown): Promise<string> {
  const reply = await withAccount(post(bearer, rpc("tools/call", { name, arguments: input })), answerMcp);
  return `${reply.status} ${await reply.text()}`;
}

beforeAll(async () => {
  vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", PUBLISHABLE_KEY);
  const real = globalThis.fetch;
  vi.stubGlobal("fetch", (input: string | URL | Request, init?: RequestInit) =>
    String(input instanceof Request ? input.url : input).endsWith("/.well-known/jwks.json")
      ? Promise.resolve(Response.json(jwks))
      : real(input, init),
  );
  await db().user.createMany({
    data: [
      { id: OWNER },
      { id: OTHER },
      { id: MANY },
      { id: BLOCKED, blockedAt: new Date() },
      { id: GONE, deletedAt: new Date() },
    ],
  });
  await db().link.createMany({
    data: [
      { code: code("mine"), destination: "https://example.com/mine", ownerId: OWNER },
      { code: code("theirs"), destination: "https://example.com/theirs", ownerId: OTHER },
    ],
  });
});
beforeEach(() => {
  who.id = OWNER;
  limits.blocked.clear();
  limits.asked.length = 0;
  names.list = [{ clientId: "app_1", name: "  Test   app " }];
  names.down = false;
  reported.length = 0;
});
afterAll(async () => {
  await Promise.all(background);
  await db().user.deleteMany({ where: { id: { in: everyone } } });
});

describe("signing in from an app", () => {
  it("connects an app once, also when its first requests come together", async () => {
    const all = await Promise.all(Array.from({ length: 6 }, () => enter(post(token(NEW)))));
    const ids = new Set(all.map((found) => (found instanceof Response ? found.status : found.keyId)));
    expect(ids.size).toBe(1);
    expect(all[0]).toMatchObject({ userId: NEW, blocked: false, scopes: ["links:read", "links:write"] });
    const rows = await db().apiKey.findMany({ where: { ownerId: NEW } });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: "Test app", clientId: "app_1", hash: hashConnection({ userId: NEW, clientId: "app_1" }) });
  });

  it("stores no part of the token and shows nothing secret to the page", async () => {
    const bearer = token(OWNER);
    await enter(post(bearer));
    const sign = bearer.split(".")[2] ?? "";
    const rows = JSON.stringify(await db().apiKey.findMany({ where: { ownerId: OWNER } }));
    expect(rows).not.toContain(sign);
    const listed = JSON.stringify(await listConnections(OWNER));
    expect(listed).toContain("Test app");
    expect(listed).not.toMatch(/hash|clientId|app_1/);
  });

  it("answers a new app before its name is known, and saves the name afterwards", async () => {
    let answer = () => {};
    names.wait = new Promise<void>((done) => (answer = done));
    names.list = [{ clientId: "app_slow", name: "Slow name" }];
    const before = background.length;
    expect(await enter(post(token(OTHER, { client_id: "app_slow" })))).toMatchObject({ userId: OTHER });
    const find = () => db().apiKey.findFirst({ where: { ownerId: OTHER, clientId: "app_slow" }, select: { name: true } });
    expect(await find()).toEqual({ name: "App without a name" });
    names.wait = Promise.resolve();
    answer();
    await Promise.all(background.slice(before));
    expect(await find()).toEqual({ name: "Slow name" });
  });

  it("names an app that has an address by its host, and works when its name cannot be read", async () => {
    await enter(post(token(OWNER, { client_id: "https://app.example.com/client.json" })));
    names.down = true;
    expect(await status(post(token(OWNER, { client_id: "app_silent" })))).toBe(200);
    expect(reported).toHaveLength(1);
    const found = (await listConnections(OWNER)).map(({ name }) => name);
    expect(found).toEqual(expect.arrayContaining(["app.example.com", "App without a name"]));
  });

  it("counts requests against the connection, like a key", async () => {
    const caller = (await enter(post(token(OWNER)))) as Caller;
    expect(limits.asked).toEqual([["mcp", caller.keyId]]);
    limits.blocked.add("mcp");
    expect(await status(post(token(OWNER)))).toBe(429);
  });
});

describe("refusals", () => {
  it("shows the way to sign in when nothing was sent", async () => {
    const reply = (await enter(post(null))) as Response;
    expect(reply.status).toBe(401);
    expect(reply.headers.get("www-authenticate")).toContain("/.well-known/oauth-protected-resource/api/mcp");
  });

  it("asks for a new sign-in after a wrong or expired token", async () => {
    const past = Math.floor(Date.now() / 1000) - 7200;
    const bad = [
      token(OWNER, { iat: past, nbf: past, exp: past + 60 }),
      token(OWNER, { aud: "https://other.test/api/mcp" }),
      token(OWNER, { aud: undefined }),
      token(OWNER, { iss: "https://evil.test" }),
      makeToken(RESOURCE, { claims: { sub: OWNER, client_id: "app_1" }, key: stranger }),
    ];
    for (const bearer of bad) {
      const reply = (await enter(post(bearer))) as Response;
      expect(reply.status).toBe(401);
      expect(reply.headers.get("www-authenticate")).toContain('error="invalid_token"');
      expect(await reply.text()).not.toContain(bearer.slice(0, 40));
    }
    // The expired one was no guess, and nothing reached the reports.
    expect(limits.asked.map(([rule]) => rule)).toEqual(["wrongKey", "wrongKey", "wrongKey", "wrongKey"]);
    expect(reported).toEqual([]);
  });

  it("slows down made-up tokens but never expired or good ones", async () => {
    limits.blocked.add("wrongKey");
    const past = Math.floor(Date.now() / 1000) - 7200;
    expect(await status(post("oat_made_up"))).toBe(429);
    expect(await status(post(token(OWNER, { iat: past, nbf: past, exp: past + 60 })))).toBe(401);
    expect(await status(post(token(OWNER)))).toBe(200);
  });

  it("keeps out blocked and deleted accounts, and deleted ones are not made again", async () => {
    expect(await status(post(token(BLOCKED)))).toBe(403);
    expect(await status(post(token(GONE)))).toBe(401);
    expect(await db().apiKey.count({ where: { ownerId: GONE } })).toBe(0);
    expect((await db().user.findUniqueOrThrow({ where: { id: GONE } })).deletedAt).not.toBeNull();
  });

  it("does not let in a token without our permissions", async () => {
    const reply = (await enter(post(token(OWNER, { scope: "openid email", client_id: "app_none" })))) as Response;
    expect(reply.status).toBe(403);
    expect(reply.headers.get("www-authenticate")).toContain('error="insufficient_scope"');
    expect(await db().apiKey.count({ where: { clientId: "app_none" } })).toBe(0);
  });

  it("still refuses other websites", async () => {
    expect(await status(post(token(OWNER), rpc("tools/list"), { origin: "https://evil.test" }))).toBe(403);
  });
});

describe("one account never reaches another", () => {
  it("finds, reads and changes only its own links", async () => {
    const mine = token(OWNER);
    expect(await use(mine, "list_links", {})).toContain(code("mine"));
    expect(await use(mine, "list_links", {})).not.toContain(code("theirs"));
    for (const name of ["get_link_stats", "get_qr_code", "turn_link_off", "turn_link_on"]) {
      expect(await use(mine, name, { link: code("theirs") })).toContain("no link with that name");
    }
    expect((await db().link.findUniqueOrThrow({ where: { code: code("theirs") } })).disabledAt).toBeNull();
    expect(await use(mine, "turn_link_off", { link: code("mine") })).toContain("turned off");
    expect(await use(mine, "turn_link_on", { link: code("mine") })).toContain("turned on");
  });

  it("takes the account from the token, not from anything the app writes", async () => {
    const input = { userId: OTHER, ownerId: OTHER };
    expect(await use(token(OWNER), "list_links", input)).not.toContain(code("theirs"));
    const caller = await enter(post(token(OWNER), rpc("tools/list"), { "x-user-id": OTHER, cookie: `user=${OTHER}` }));
    expect(caller).toMatchObject({ userId: OWNER });
  });

  it("keeps the same app apart for two people", async () => {
    const [a, b] = [await enter(post(token(OWNER))), await enter(post(token(OTHER)))] as Caller[];
    expect(a?.keyId).not.toBe(b?.keyId);
    who.id = OTHER;
    await setConnected(a?.keyId ?? "", false);
    expect(await status(post(token(OWNER)))).toBe(200);
  });
});

describe("permissions", () => {
  const reader = () => token(OWNER, { scope: "links:read", client_id: "app_reader" });
  const writer = () => token(OWNER, { scope: "links:write", client_id: "app_writer" });

  it("lets a reading app read, and refuses every change", async () => {
    expect(await use(reader(), "list_links", {})).toContain(code("mine"));
    for (const [name, scope] of Object.entries(needs)) {
      const reply = await use(scope === "links:write" ? reader() : writer(), name, { link: code("mine") });
      expect(reply).toMatch(/^403 .*did not allow/);
    }
    expect((await db().link.findUniqueOrThrow({ where: { code: code("mine") } })).disabledAt).toBeNull();
  });

  it("holds inside the tools too, if something gets past the gate", async () => {
    const caller = (await enter(post(reader()))) as Caller;
    const body = rpc("tools/call", { name: "turn_link_off", arguments: { link: code("mine") } });
    expect(await (await answerMcp(post(null, body), caller)).text()).toContain("did not allow");
    expect((await db().link.findUniqueOrThrow({ where: { code: code("mine") } })).disabledAt).toBeNull();
  });
});

describe("disconnecting", () => {
  it("works at once, survives a new token, and can be undone", async () => {
    const found = (await enter(post(token(OWNER)))) as Caller;
    expect(await setConnected(found.keyId, false)).toMatchObject({ ok: true });
    for (const bearer of [token(OWNER), token(OWNER, { jti: "oat_new", iat: Math.floor(Date.now() / 1000) })]) {
      const reply = (await enter(post(bearer))) as Response;
      expect(reply.status).toBe(403);
      expect(await reply.text()).toContain("disconnected this app");
    }
    expect((await listConnections(OWNER)).find(({ id }) => id === found.keyId)).toMatchObject({ connected: false });
    expect(await setConnected(found.keyId, true)).toMatchObject({ ok: true });
    expect(await enter(post(token(OWNER)))).toMatchObject({ keyId: found.keyId });
  });

  it("has a limit of connected apps, also when many come at once", async () => {
    const row = (i: number) => ({ ownerId: MANY, name: "x", ending: "abcd", clientId: `many_${i}`, hash: hashConnection({ userId: MANY, clientId: `many_${i}` }) });
    await db().apiKey.createMany({ data: Array.from({ length: CONNECTIONS_MAX - 1 }, (_, i) => row(i)) });
    const replies = await Promise.all(["new_1", "new_2", "new_3"].map((client_id) => status(post(token(MANY, { client_id })))));
    expect(replies.sort()).toEqual([200, 403, 403]);

    who.id = MANY;
    const first = await db().apiKey.findFirstOrThrow({ where: { ownerId: MANY, clientId: "many_0" } });
    await setConnected(first.id, false);
    expect(await status(post(token(MANY, { client_id: "new_4" })))).toBe(200);
    expect(await setConnected(first.id, true)).toMatchObject({ message: expect.stringContaining(`${CONNECTIONS_MAX}`) });
  });
});

describe("beside API keys", () => {
  it("leaves keys as they were, in number, list and rights", async () => {
    who.id = MANY; // Has all the connected apps there can be.
    const data = new FormData();
    data.set("name", "Laptop");
    const { key } = await createKey({}, data);
    expect(key).toMatch(/^tt_/);
    expect(await listKeys(MANY)).toHaveLength(1);
    expect(KEYS_MAX).toBe(10);
    expect(await enter(post(key ?? ""))).toMatchObject({ userId: MANY, scopes: ["links:read", "links:write"] });

    const [item] = await listKeys(MANY);
    expect(await setConnected(item?.id ?? "", false)).toMatchObject({ ok: true });
    expect(await status(post(key ?? ""))).toBe(200); // Not an app, so nothing happened to it.
    await revokeKey(item?.id ?? "");
    const reply = (await enter(post(key ?? ""))) as Response;
    expect(reply.status).toBe(401);
    // The same words as before sign-in existed, so key apps do not start to sign in.
    expect(reply.headers.get("www-authenticate")).toBe('Bearer realm="TapTrail", error="invalid_token"');
  });

  it("counts what apps do for the admin panel", async () => {
    await use(token(OWNER), "list_links", {});
    await Promise.all(background);
    const seen = await getAssistantUser(OWNER, 7);
    const app = seen?.keys.find(({ name }) => name === "Test app");
    expect(app).toMatchObject({ signedIn: true });
    expect(app?.calls).toBeGreaterThan(0);
  });
});

describe("what the tools say about themselves", () => {
  it("marks reading and stopping correctly", async () => {
    const text = await (await withAccount(post(token(OWNER)), answerMcp)).text();
    const line = text.trimStart().startsWith("{") ? text : (text.split("\n").find((part) => part.startsWith("data: ")) ?? "").slice(6);
    const { result } = JSON.parse(line) as { result: { tools: { name: string; annotations: Record<string, boolean> }[] } };
    expect(result.tools.map(({ name }) => name).sort()).toEqual(Object.keys(needs).sort());
    for (const { name, annotations } of result.tools) {
      expect(annotations.readOnlyHint).toBe(needs[name as keyof typeof needs] === "links:read");
      if (!annotations.readOnlyHint) expect(annotations.destructiveHint).toBe(name === "turn_link_off");
    }
  });
});
