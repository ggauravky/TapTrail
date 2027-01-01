import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const who = vi.hoisted(() => ({ id: "", space: "" }));
const tag = vi.hoisted(() => Math.random().toString(36).slice(2, 10).replaceAll(/[^a-z0-9]/g, "x"));
const limit = vi.hoisted(() => ({ spent: "" }));
const waiting = vi.hoisted(() => ({ tasks: [] as Promise<unknown>[] }));

vi.mock("next/server", () => ({ after: (task: () => Promise<unknown>) => void waiting.tasks.push(task()) }));
vi.mock("next/cache", () => ({ io: async () => {}, revalidatePath: () => {} }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-real-ip": "203.0.113.72", ...(who.space && { cookie: `space=${who.space}` }) }) }));
vi.mock("@/lib/auth", () => ({ requireUserId: async () => who.id, currentUserId: async () => who.id || null }));
vi.mock("@/lib/security/turnstile", () => ({ verifyTurnstile: async () => true }));
vi.mock("@/lib/security/rate-limit", async (load) => ({
  ...(await load<typeof import("@/lib/security/rate-limit")>()),
  allowed: async (rule: string) => rule !== limit.spent,
  take: async (rule: string) => ({ ok: rule !== limit.spent, limit: rule === "api" ? 60 : 1000, left: rule === limit.spent ? 0 : rule === "api" ? 59 : 999, reset: Date.now() + 30_000 }),
  takeAll: async (rules: string[]) => rules.find((rule) => rule === limit.spent) ?? null,
}));

import { GET as redirectTo } from "@/app/[code]/route";
import { GET as campaignNumbers } from "@/app/api/v1/campaigns/[id]/stats/route";
import { GET as campaigns } from "@/app/api/v1/campaigns/route";
import { DELETE as remove, GET as read, PATCH as patch } from "@/app/api/v1/links/[id]/route";
import { GET as numbers } from "@/app/api/v1/links/[id]/stats/route";
import { GET as list, POST as create } from "@/app/api/v1/links/route";
import { GET as me } from "@/app/api/v1/me/route";
import { createToken, revokeToken } from "@/lib/api/actions";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { hashKey, newKey } from "@/lib/keys/key";

const ids = { MAYA: `test_api_maya_${tag}`, EVE: `test_api_eve_${tag}`, TEAM: `team_${crypto.randomUUID()}` };
const all = Object.values(ids);
const as = (id: string, space = "") => Object.assign(who, { id, space });
const code = (name: string) => `${name}-${tag}`;

type Options = { key?: string; json?: unknown; headers?: Record<string, string>; body?: string };
const request = (method: string, path: string, { key = keys.maya, json, headers = {}, body }: Options = {}) =>
  new Request(new URL(`/api/v1${path}`, env().NEXT_PUBLIC_APP_URL), {
    method,
    headers: { ...(key && { authorization: `Bearer ${key}` }), ...(json !== undefined && { "content-type": "application/json" }), "x-real-ip": "203.0.113.73", ...headers },
    body: body ?? (json === undefined ? undefined : JSON.stringify(json)),
  });
/** What Next.js really passes to an address without a part in brackets. */
const none = { params: undefined } as unknown as { params: Promise<Record<string, never>> };
const at = (id: string) => ({ params: Promise.resolve({ id }) });
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- answers of many shapes
const open = async (reply: Response) => ({ status: reply.status, body: (reply.status === 204 ? null : await reply.json()) as any, headers: reply.headers });
const make = async (json: unknown, options: Options = {}) => open(await create(request("POST", "/links", { json, ...options }), none));
const get = async (id: string, options?: Options) => open(await read(request("GET", `/links/${id}`, options), at(id)));
const change = async (id: string, json: unknown, options: Options = {}) => open(await patch(request("PATCH", `/links/${id}`, { json, ...options }), at(id)));
const all_ = async (query = "", options?: Options) => open(await list(request("GET", `/links${query}`, options), none));
const visit = async (name: string) => {
  const reply = await redirectTo(new Request(new URL(`/${name}`, env().NEXT_PUBLIC_APP_URL), { headers: { "x-real-ip": "203.0.113.9", "user-agent": "Mozilla/5.0 (Windows NT 10.0) Chrome/140.0.0.0" } }) as never, { params: Promise.resolve({ code: name }) });
  return [reply.status, reply.headers.get("location")];
};

const keys = { maya: "", reader: "", eve: "", team: "" };
async function token(name: string, access = "write", days = "90") {
  const data = new FormData();
  for (const [field, value] of Object.entries({ name, access, days })) data.set(field, value);
  return createToken({}, data);
}

beforeAll(async () => {
  await db().user.createMany({ data: all.map((id) => ({ id })) });
  await db().team.create({ data: { id: ids.TEAM, name: "Shop", createdBy: ids.MAYA, members: { create: [{ userId: ids.MAYA, role: "OWNER" }, { userId: ids.EVE, role: "EDITOR" }] } } });
  as(ids.MAYA);
  keys.maya = (await token("Backend")).key!;
  keys.reader = (await token("Reader", "read", "0")).key!;
  as(ids.MAYA, ids.TEAM);
  keys.team = (await token("Team")).key!;
  as(ids.EVE);
  keys.eve = (await token("Eve")).key!;
});
beforeEach(() => {
  as(ids.MAYA);
  limit.spent = "";
});
afterAll(async () => {
  await Promise.all(waiting.tasks);
  await db().teamMember.deleteMany({ where: { teamId: ids.TEAM } });
  await db().team.deleteMany({ where: { id: ids.TEAM } });
  await db().user.deleteMany({ where: { id: { in: all } } });
});

describe("keys", () => {
  it("are stored as a hash, and shown once", async () => {
    const rows = await db().apiToken.findMany({ where: { ownerId: ids.MAYA }, orderBy: { createdAt: "asc" } });
    expect(rows.map(({ name, canWrite, expiresAt }) => [name, canWrite, expiresAt !== null])).toEqual([["Backend", true, true], ["Reader", false, false]]);
    expect(rows[0].hash).toBe(hashKey(keys.maya));
    expect(JSON.stringify(rows)).not.toContain(keys.maya);
  });
  it("say whose links they reach, without an email", async () => {
    expect((await open(await me(request("GET", "/me"), none))).body).toMatchObject({ owner: { type: "person" }, key: { name: "Backend", can_write: true } });
    expect((await open(await me(request("GET", "/me", { key: keys.team }), none))).body.owner).toEqual({ type: "team", id: ids.TEAM, name: "Shop" });
  });
  it("refuse a missing, wrong, assistant, expired and revoked key", async () => {
    const mcp = newKey();
    await db().apiKey.create({ data: { ownerId: ids.MAYA, name: "Old", hash: hashKey(mcp), ending: mcp.slice(-4) } });
    const expired = (await token("Short")).key!;
    await db().apiToken.updateMany({ where: { hash: hashKey(expired) }, data: { expiresAt: new Date(Date.now() - 1000) } });
    const revoked = (await token("Gone")).key!;
    const { id } = await db().apiToken.findUniqueOrThrow({ where: { hash: hashKey(revoked) } });
    as(ids.EVE);
    await revokeToken(id);
    expect((await all_("", { key: revoked })).status).toBe(200);
    as(ids.MAYA);
    expect((await revokeToken(id)).ok).toBe(true);
    for (const [key, words] of [["", /Send your API key/], [`${keys.maya}x`, /wrong/], [mcp, /AI assistants/], [expired, /expired/], [revoked, /revoked/]] as const) {
      const { status, body, headers } = await all_("", { key });
      expect([status, body.error.code], String(words)).toEqual([401, "unauthorized"]);
      expect(body.error.message).toMatch(words);
      expect(headers.get("www-authenticate")).toContain("Bearer");
    }
  });
  it("that only read cannot write", async () => {
    expect((await make({ destination: "https://a.example/" }, { key: keys.reader })).status).toBe(403);
    expect((await all_("", { key: keys.reader })).status).toBe(200);
  });
  it("stop with a blocked account", async () => {
    await db().user.update({ where: { id: ids.EVE }, data: { blockedAt: new Date() } });
    expect((await all_("", { key: keys.eve })).status).toBe(403);
    await db().user.update({ where: { id: ids.EVE }, data: { blockedAt: null } });
  });
});

describe("links", () => {
  let id = "";
  it("are made with every setting, and work", async () => {
    const { status, body, headers } = await make({ destination: "https://shop.example/spring", name: code("spring"), tags: ["Spring", "spring"], expires_at: "2099-01-01T00:00:00Z", click_limit: 500 });
    expect(status).toBe(201);
    expect(body).toMatchObject({ name: code("spring"), destination: "https://shop.example/spring", state: "on", clicks: 0, tags: ["spring"], expires_at: "2099-01-01T00:00:00.000Z", click_limit: 500, has_password: false });
    expect(headers.get("location")).toBe(`/api/v1/links/${body.id}`);
    id = body.id;
    expect(await visit(code("spring"))).toEqual([302, "https://shop.example/spring"]);
  });
  it("go through the same checks as on the website", async () => {
    for (const [sent, status, field] of [
      [{ destination: "http://127.0.0.1/" }, 422, "destination"], [{ destination: "http://10.0.0.8/x" }, 422, "destination"], [{ destination: "javascript:alert(1)" }, 422, "destination"],
      [{ destination: new URL("/abc", env().NEXT_PUBLIC_APP_URL).href }, 422, "destination"], [{ destination: "https://paypa1.com/login" }, 422, "destination"],
      [{ destination: "https://a.example/", name: "admin" }, 422, "name"], [{ destination: "https://a.example/", name: code("SPRING") }, 409, "name"],
      [{ destination: "https://a.example/", expires_at: "2001-01-01T00:00:00Z" }, 422, "expires_at"], [{ destination: "https://a.example/", expires_at: "tomorrow" }, 422, "expires_at"],
      [{ destination: "https://a.example/", password: "abc" }, 422, "password"], [{ destination: "https://a.example/", campaign_id: crypto.randomUUID() }, 422, undefined], [{}, 422, "destination"],
    ] as const) {
      const { status: got, body } = await make(sent);
      expect([got, body.error?.field], JSON.stringify(sent)).toEqual([status, field]);
    }
  });
  it("refuse what is not JSON, too long, or sent by another website's form", async () => {
    expect((await make(undefined, { headers: { "content-type": "application/json" }, body: "{" })).body.error.code).toBe("bad_request");
    expect((await make(undefined, { headers: { "content-type": "text/plain" }, body: "{}" })).status).toBe(400);
    expect((await make({ destination: `https://a.example/${"x".repeat(20_000)}` })).status).toBe(413);
  });
  it("are listed in pages that do not shift", async () => {
    for (const name of ["one", "two", "three"]) await make({ destination: `https://${name}.example/`, name: code(name), tags: ["page"] });
    const first = await all_("?limit=2&tag=page");
    expect(first.body.data.map((link: { name: string }) => link.name)).toEqual([code("three"), code("two")]);
    await make({ destination: "https://four.example/", name: code("four"), tags: ["page"] });
    const second = await all_(`?limit=2&tag=page&cursor=${first.body.next_cursor}`);
    expect(second.body).toMatchObject({ data: [{ name: code("one") }], next_cursor: null });
    expect((await all_("?cursor=nonsense")).status).toBe(422);
    expect((await all_(`?name=${code("ONE").toUpperCase()}`)).body.data).toHaveLength(1);
    expect((await all_("?nmae=x")).body.error).toMatchObject({ code: "invalid", field: "nmae" });
    expect((await all_("?name=%25")).body.data).toEqual([]);
  });
  it("change only what is named", async () => {
    expect((await change(id, { password: "secret99" })).body).toMatchObject({ has_password: true, click_limit: 500, tags: ["spring"], expires_at: "2099-01-01T00:00:00.000Z" });
    expect((await change(id, { password: null, click_limit: null, expires_at: null, tags: [] })).body).toMatchObject({ has_password: false, click_limit: null, expires_at: null, tags: [] });
    expect((await change(id, { destination: "https://shop.example/summer" })).body.destination).toBe("https://shop.example/summer");
    expect(await visit(code("spring"))).toEqual([302, "https://shop.example/summer"]);
    expect((await change(id, { destination: "http://192.168.0.1/" })).status).toBe(422);
    expect((await change(id, { name: "other" })).body.error).toMatchObject({ code: "invalid", field: "name" });
    expect((await get(id)).body.destination).toBe("https://shop.example/summer");
  });
  it("are turned off and on again at once", async () => {
    expect((await change(id, { active: false })).body.state).toBe("off");
    expect((await visit(code("spring")))[0]).not.toBe(302);
    expect((await change(id, { active: true })).body.state).toBe("on");
    expect((await visit(code("spring")))[0]).toBe(302);
  });
  it("of others look as if they did not exist", async () => {
    const eve = { key: keys.eve };
    for (const reply of [await get(id, eve), await change(id, { active: false }, eve), await open(await remove(request("DELETE", `/links/${id}`, eve), at(id))), await open(await numbers(request("GET", `/links/${id}/stats`, eve), at(id))), await get("nonsense")]) {
      expect([reply.status, reply.body.error.code]).toEqual([404, "not_found"]);
    }
    expect((await all_("", eve)).body.data).toEqual([]);
    expect((await get(id, { key: keys.team })).status).toBe(404);
  });
  it("disabled by TapTrail cannot be changed", async () => {
    await db().link.update({ where: { id }, data: { blockedAt: new Date() } });
    expect((await change(id, { active: true })).status).toBe(422);
    expect((await get(id)).body.state).toBe("blocked");
    await db().link.update({ where: { id }, data: { blockedAt: null } });
  });
  it("have numbers", async () => {
    await Promise.all(waiting.tasks); // The visits above count too.
    const day = new Date(new Date().toISOString().slice(0, 10));
    await db().dailyStat.upsert({ where: { linkId_day: { linkId: id, day } }, create: { linkId: id, day, clicks: 3, visitors: 2, bots: 1 }, update: { clicks: 3, visitors: 2, bots: 1 } });
    await db().click.createMany({ data: [1, 2, 3].map(() => ({ linkId: id, trafficType: "HUMAN" as const, device: "MOBILE" as const, country: "IN", source: "qr" })) });
    const { body } = await open(await numbers(request("GET", `/links/${id}/stats?days=7`), at(id)));
    expect(body).toMatchObject({ link_id: id, days: 7, daily_visitors: 2, bots: 1, countries: expect.arrayContaining([{ label: "India", clicks: 3 }]) });
    expect(body.by_day).toHaveLength(7);
    expect((await open(await numbers(request("GET", `/links/${id}/stats?days=8`), at(id)))).status).toBe(422);
  });
  it("can be deleted, and stop", async () => {
    expect((await open(await remove(request("DELETE", `/links/${id}`), at(id)))).status).toBe(204);
    expect((await get(id)).status).toBe(404);
    expect((await visit(code("spring")))[0]).not.toBe(302);
    expect(await db().link.findUnique({ where: { id }, select: { deletedBy: true } })).toEqual({ deletedBy: ids.MAYA });
  });
});

describe("the same request sent twice", () => {
  const again = { "idempotency-key": `order-${tag}` };
  it("makes one link, also at the same moment", async () => {
    const sent = { destination: "https://twice.example/", tags: ["twice"] };
    const replies = await Promise.all([make(sent, { headers: again }), make(sent, { headers: again }), make(sent, { headers: again })]);
    expect(replies.filter(({ status }) => status === 201).length).toBeGreaterThan(0);
    for (const { status } of replies) expect([201, 409]).toContain(status);
    const late = await make(sent, { headers: again });
    expect([late.status, late.headers.get("idempotency-replayed")]).toEqual([201, "true"]);
    expect((await all_("?tag=twice")).body.data).toHaveLength(1);
  });
  it("is refused with other contents, and for strange keys", async () => {
    expect((await make({ destination: "https://other.example/" }, { headers: again })).body.error.code).toBe("key_reused");
    expect((await make({ destination: "https://other.example/" }, { headers: { "idempotency-key": "a b" } })).status).toBe(400);
  });
  it("belongs to one account", async () => {
    expect((await make({ destination: "https://eve.example/" }, { headers: again, key: keys.eve })).status).toBe(201);
  });
  it("may be tried again after an error, and after it was cut off", async () => {
    const headers = { "idempotency-key": `retry-${tag}` };
    limit.spent = "mcpDay";
    expect((await make({ destination: "https://retry.example/" }, { headers })).status).toBe(429);
    limit.spent = "";
    const made = await make({ destination: "https://retry.example/", tags: ["retry"] }, { headers });
    expect(made.status).toBe(201);
    await db().apiRequest.updateMany({ where: { ownerId: ids.MAYA, key: headers["idempotency-key"] }, data: { status: null, createdAt: new Date(Date.now() - 120_000) } });
    expect((await make({ destination: "https://retry.example/", tags: ["retry"] }, { headers })).body.id).toBe(made.body.id);
  });
});

describe("limits", () => {
  it("are told in every answer", async () => {
    const { headers } = await all_();
    expect([headers.get("ratelimit-limit"), headers.get("ratelimit-remaining")]).toEqual(["60", "59"]);
    expect(Number(headers.get("ratelimit-reset"))).toBeGreaterThan(0);
    expect(headers.get("access-control-allow-origin")).toBeNull();
    expect(headers.get("cache-control")).toContain("no-store");
  });
  it.each([["api", /60 requests a minute/], ["apiDay", /1,000 requests/]])("%s stops with 429", async (rule, words) => {
    limit.spent = rule;
    const { status, body, headers } = await all_();
    expect(status).toBe(429);
    expect(body.error.message).toMatch(words);
    expect(Number(headers.get("retry-after"))).toBeGreaterThan(0);
  });
  it("of new links stop only new links", async () => {
    limit.spent = "mcpDay";
    expect((await make({ destination: "https://a.example/" })).body.error.code).toBe("too_many_requests");
    expect((await all_()).status).toBe(200);
  });
  it("and the pause refuse everything", async () => {
    await db().pause.upsert({ where: { name: "apiKeys" }, create: { name: "apiKeys", since: new Date() }, update: { since: new Date() } });
    try {
      expect((await all_()).status).toBe(503);
      expect((await token("Paused")).ok).toBeFalsy();
    } finally {
      await db().pause.update({ where: { name: "apiKeys" }, data: { since: null } });
    }
  });
  it("count the requests of each key", async () => {
    await Promise.all(waiting.tasks);
    const { days, lastUsedAt } = await db().apiToken.findUniqueOrThrow({ where: { hash: hashKey(keys.maya) }, include: { days: true } });
    expect(days[0].requests).toBeGreaterThan(20);
    expect(days[0].errors).toBeGreaterThan(5);
    expect(lastUsedAt).not.toBeNull();
  });
});

describe("keys of a team", () => {
  it("make links of the team, and remember who", async () => {
    const { body } = await make({ destination: "https://team.example/", name: code("team") }, { key: keys.team });
    expect(await db().link.findUnique({ where: { id: body.id }, select: { ownerId: true, madeBy: true } })).toEqual({ ownerId: ids.TEAM, madeBy: ids.MAYA });
    expect((await get(body.id)).status).toBe(404);
  });
  it("are only for its owners", async () => {
    as(ids.EVE, ids.TEAM);
    expect((await token("Mine")).ok).toBeFalsy();
  });
  it("stop when their maker is no owner any more", async () => {
    const where = { teamId_userId: { teamId: ids.TEAM, userId: ids.MAYA } };
    await db().teamMember.update({ where, data: { role: "EDITOR" } });
    expect((await all_("", { key: keys.team })).status).toBe(401);
    await db().teamMember.update({ where, data: { role: "OWNER", removedAt: new Date() } });
    expect((await all_("", { key: keys.team })).status).toBe(401);
    await db().teamMember.update({ where, data: { removedAt: null } });
    expect((await all_("", { key: keys.team })).status).toBe(200);
  });
});

it("shows campaigns with their numbers", async () => {
  const campaign = await db().campaign.create({ data: { ownerId: ids.MAYA, name: "Launch" } });
  const { body: link } = await make({ destination: "https://launch.example/", campaign_id: campaign.id });
  expect(link.campaign_id).toBe(campaign.id);
  expect((await open(await campaigns(request("GET", "/campaigns"), none))).body.data).toMatchObject([{ id: campaign.id, name: "Launch", links: 1 }]);
  expect((await open(await campaignNumbers(request("GET", `/campaigns/${campaign.id}/stats`), at(campaign.id)))).body).toMatchObject({ campaign_id: campaign.id, clicks: 0 });
  expect((await open(await campaignNumbers(request("GET", `/campaigns/${campaign.id}/stats`, { key: keys.eve }), at(campaign.id)))).status).toBe(404);
  expect((await change(link.id, { campaign_id: null })).body.campaign_id).toBeNull();
});
