import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const limits = vi.hoisted(() => ({ blocked: new Set<string>(), late: false, down: false, used: 0, cacheDown: false }));
const google = vi.hoisted(() => ({ threat: null as string | null, slow: 0, asked: 0 }));
const background = vi.hoisted((): Promise<unknown>[] => []);
const cleared = vi.hoisted((): string[] => []);
const reported = vi.hoisted((): unknown[] => []);

vi.mock("next/server", () => ({ after: (task: () => Promise<unknown>) => void background.push(task()) }));
vi.mock("next/cache", () => ({ io: async () => {}, revalidatePath: () => {} }));
vi.mock("@/lib/auth", () => ({ requireUserId: async () => "nobody" }));
vi.mock("@/lib/errors", () => ({ reportError: async (...args: unknown[]) => void reported.push(args) }));
vi.mock("@/lib/links/cache", () => ({
  updateCache: async (codes: string[]) => (cleared.push(...codes), !limits.cacheDown),
  clearCacheLater: (code: string) => void cleared.push(code),
}));
vi.mock("@/lib/security/safe-browsing", () => ({
  findThreat: async () => {
    google.asked++;
    await new Promise((resolve) => setTimeout(resolve, google.slow));
    return google.threat;
  },
}));
vi.mock("@/lib/security/rate-limit", () => ({
  allowed: async (rule: string) => {
    if (limits.down) throw new Error("Redis is down at 10.0.0.1");
    return !limits.blocked.has(rule);
  },
  // "late" is a limit that runs out between the first look and the taking.
  usedUp: async (rule: string) => limits.blocked.has(rule) && !limits.late,
  takeAll: async (rules: string[]) => {
    const refused = rules.find((rule) => limits.blocked.has(rule)) ?? null;
    if (!refused) limits.used++;
    return refused;
  },
  giveBack: async () => void limits.used--,
}));

import { db } from "@/lib/db";
import { hashKey, newKey } from "@/lib/keys/key";
import { withAccount } from "@/lib/mcp/gate";
import { answerMcp } from "@/lib/mcp/server";

const OWNER = `test_${randomUUID()}`;
const OTHER = `test_${randomUUID()}`;
const keys = { [OWNER]: newKey(), [OTHER]: newKey() };
/** Names are unique for everyone, so each run has its own. */
const run = Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 6).padEnd(6, "q");
const site = (path: string) => `https://${run}.example.com/${path}`;

type Json = Record<string, unknown>;
type Answer = { error: boolean; text: string; data: Json; content: { type: string; data?: string; mimeType?: string }[] };

async function rpc(method: string, params: Json, user = OWNER): Promise<Json> {
  const request = new Request("https://taptrail.test/api/mcp", {
    method: "POST",
    headers: {
      authorization: `Bearer ${keys[user]}`,
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const text = await (await withAccount(request, answerMcp)).text();
  return JSON.parse(text.replace(/^[\s\S]*?data: /, "")) as Json;
}
async function call(name: string, args: Json, user = OWNER): Promise<Answer> {
  const reply = await rpc("tools/call", { name, arguments: args }, user);
  const result = (reply.result ?? { isError: true, content: [{ type: "text", text: JSON.stringify(reply.error) }] }) as {
    isError?: boolean;
    content: { type: string; text?: string; data?: string; mimeType?: string }[];
  };
  const text = result.content.find((part) => part.type === "text")?.text ?? "";
  let data: Json = {};
  try {
    data = JSON.parse(text) as Json;
  } catch {
    // Errors are plain sentences.
  }
  return { error: result.isError === true, text, data, content: result.content };
}
type Result = { result: string; name: string; short_url: string; destination: string; note?: string; problem?: string; free_names?: string[] };
const shorten = async (links: Json[], user = OWNER) => (await call("shorten_link", { links }, user)).data.results as Result[];
const countTo = (destination: string, ownerId = OWNER) => db().link.count({ where: { ownerId, destination } });

beforeAll(async () => {
  await db().user.createMany({ data: [{ id: OWNER }, { id: OTHER }] });
  await db().apiKey.createMany({
    data: [OWNER, OTHER].map((id) => ({ ownerId: id, name: "Test", hash: hashKey(keys[id]), ending: "test" })),
  });
});
beforeEach(() => {
  limits.blocked.clear();
  Object.assign(limits, { down: false, late: false, used: 0, cacheDown: false });
  Object.assign(google, { threat: null, slow: 0, asked: 0 });
  reported.length = 0;
});
afterAll(async () => {
  await Promise.all(background);
  await db().user.deleteMany({ where: { id: { in: [OWNER, OTHER] } } });
});

describe("the list of tools", () => {
  it("has the seven tools, each with a title and honest hints", async () => {
    const { tools } = (await rpc("tools/list", {})).result as {
      tools: { name: string; title: string; annotations: Record<string, boolean>; inputSchema: Json }[];
    };
    expect(tools.map(({ name }) => name)).toEqual([
      "shorten_link", "find_links", "list_links", "get_link_stats", "get_qr_code", "turn_link_off", "turn_link_on",
    ]);
    const names = (hint: string) => tools.filter(({ annotations }) => annotations[hint]).map(({ name }) => name);
    expect(names("readOnlyHint")).toEqual(["find_links", "list_links", "get_link_stats", "get_qr_code"]);
    expect(names("destructiveHint")).toEqual(["turn_link_off"]);
    for (const tool of tools) {
      expect(tool.title).toBeTruthy();
      expect(tool.inputSchema.additionalProperties).toBe(false);
    }
  });

  it("refuses fields it does not know, and too many links", async () => {
    expect((await call("shorten_link", { links: [{ url: site("a"), owner: OTHER }] })).error).toBe(true);
    expect((await call("list_links", { ownerId: OTHER })).error).toBe(true);
    expect((await call("shorten_link", { links: Array.from({ length: 11 }, () => ({ url: site("a") })) })).error).toBe(true);
    expect((await call("shorten_link", { links: [] })).error).toBe(true);
    expect(await countTo(site("a"))).toBe(0);
  });
});

describe("shorten_link", () => {
  it("makes a random code without a name", async () => {
    const [made] = await shorten([{ url: site("random") }]);
    expect(made).toMatchObject({ result: "created", destination: site("random") });
    expect(made.name).toMatch(/^[0-9A-Za-z]{7}$/);
    expect(made.short_url.endsWith(`/${made.name}`)).toBe(true);
    expect(cleared).toContain(made.name);
  });

  it("uses exactly the name a user chose, and offers free ones when it is taken", async () => {
    const name = `${run}-gaurav`;
    expect((await shorten([{ url: site("exact"), exact_name: name }]))[0]).toMatchObject({ result: "created", name });
    const [mine] = await shorten([{ url: site("exact-2"), exact_name: name.toUpperCase() }]);
    expect(mine).toMatchObject({ result: "failed" });
    expect(mine.problem).toContain("another link of this user");
    expect(mine.free_names).toHaveLength(3);
    const [theirs] = await shorten([{ url: site("exact-3"), exact_name: name }], OTHER);
    expect(theirs.problem).not.toContain("this user.");
    expect(theirs.problem).not.toContain("another link");
    expect(JSON.stringify(theirs)).not.toContain(`"${site("exact")}"`);
    expect(await countTo(site("exact-2"))).toBe(0);
    // The offer is real.
    expect((await shorten([{ url: site("exact-2"), exact_name: mine.free_names?.[0] }]))[0].result).toBe("created");
  });

  it("gives back the link when the same name and address come again", async () => {
    const wish = { url: site("again"), exact_name: `${run}-again` };
    await shorten([wish]);
    expect((await shorten([wish]))[0]).toMatchObject({ result: "already existed", name: `${run}-again` });
    expect(await countTo(site("again"))).toBe(1);
  });

  it("explains a chosen name that cannot work, without changing it", async () => {
    const [bad] = await shorten([{ url: site("bad-name"), exact_name: "Gaurav Links!" }]);
    expect(bad.result).toBe("failed");
    expect(bad.problem).toContain('"gaurav-links"');
    expect((await shorten([{ url: site("bad-name"), exact_name: "admin" }]))[0].result).toBe("failed");
    expect((await shorten([{ url: site("bad-name"), exact_name: "" }]))[0].result).toBe("failed");
    expect(await countTo(site("bad-name"))).toBe(0);
  });

  it("picks a close free name for a suggestion, in the same call", async () => {
    const name = `${run}-portfolio`;
    const made = await shorten([1, 2, 3].map((n) => ({ url: site(`p${n}`), suggested_name: name })));
    expect(made.every(({ result }) => result === "created")).toBe(true);
    expect(new Set(made.map((link) => link.name)).size).toBe(3);
    for (const link of made) expect(link.name.startsWith(name)).toBe(true);
    expect(made.filter(({ note }) => note?.includes("was not free"))).toHaveLength(2);
    const [reserved] = await shorten([{ url: site("docs"), suggested_name: "docs" }]);
    expect(reserved.name).not.toBe("docs");
    expect(reserved.result).toBe("created");
  });

  it("still makes a link when all close names are taken", async () => {
    const name = `${run}-full`;
    await db().link.createMany({
      data: [name, ...[2, 3, 4, 5, 6, 7, 8, 9].map((n) => `${name}-${n}`)].map((code) => ({ ownerId: OTHER, code, destination: site("x") })),
    });
    const [made] = await shorten([{ url: site("full"), suggested_name: name }]);
    expect(made.name).toMatch(new RegExp(`^${name}-[a-z0-9]{4}$`));
  });

  it("never puts a phone number in a suggested name", async () => {
    const [made] = await shorten([{ url: site("phone"), suggested_name: "gaurav 98765 43210" }]);
    expect(made.name).toMatch(/^[0-9A-Za-z]{7}$/);
  });

  it("returns the link of the same address unless a new one is asked for", async () => {
    const [first] = await shorten([{ url: site("same") }]);
    expect((await shorten([{ url: ` ${site("same")} `, suggested_name: "other" }]))[0]).toMatchObject({ result: "already existed", name: first.name });
    const [second] = await shorten([{ url: site("same"), new_link: true }]);
    expect(second).toMatchObject({ result: "created" });
    expect(second.name).not.toBe(first.name);
    // Someone else's link to that address is none of their business.
    expect((await shorten([{ url: site("same") }], OTHER))[0].result).toBe("created");
  });

  it("prefers a link without limits, and replaces one that no longer opens", async () => {
    const make = (data: object) => db().link.create({ data: { ownerId: OWNER, code: `${run}${randomUUID().slice(0, 8)}`, destination: site("rules"), ...data } });
    const off = await make({ disabledAt: new Date() });
    await make({ expiresAt: new Date(Date.now() - 1000) });
    const [fresh] = await shorten([{ url: site("rules") }]);
    expect(fresh).toMatchObject({ result: "created" });
    expect(fresh.note).toContain("no longer opens");
    await make({ passwordHash: "x" });
    expect((await shorten([{ url: site("rules") }]))[0]).toMatchObject({ result: "already existed", name: fresh.name });
    expect((await db().link.findUniqueOrThrow({ where: { id: off.id } })).disabledAt).not.toBeNull();
  });

  it("reports each address on its own, and makes the same one only once", async () => {
    const results = await shorten([
      { url: site("many-1") }, { url: "javascript:alert(1)" }, { url: site("many-2") }, { url: site("many-1") }, { url: "http://192.168.1.1/x" },
    ]);
    expect(results.map(({ result }) => result)).toEqual(["created", "failed", "created", "already existed", "failed"]);
    expect(results[3].name).toBe(results[0].name);
    expect(await countTo(site("many-1"))).toBe(1);
  });

  it.each([
    "javascript:alert(1)", "data:text/html,x", "file:///etc/passwd", "ftp://example.com/x", "http://localhost/x", "http://127.0.0.1/",
    "http://[::1]/", "http://169.254.169.254/latest/meta-data", "https://user:pass@example.com/", "https://usetaptrail.vercel.app/x", "my portfolio", "x",
  ])("refuses %s", async (url) => {
    const answer = await call("shorten_link", { links: [{ url }] });
    expect(answer.error).toBe(true);
    expect((answer.data.results as Result[])[0].problem).toBeTruthy();
  });

  it("refuses blocked, dangerous and lookalike addresses like the website", async () => {
    google.threat = "MALWARE";
    expect((await shorten([{ url: site("danger") }]))[0].result).toBe("failed");
    google.threat = null;
    await db().blockedDomain.create({ data: { domain: `blocked-${run}.example` } });
    try {
      expect((await shorten([{ url: `https://a.blocked-${run}.example/` }]))[0].problem).toContain("does not allow");
    } finally {
      await db().blockedDomain.delete({ where: { domain: `blocked-${run}.example` } });
    }
    const [copy] = await shorten([{ url: "https://paypa1.com/login" }]);
    expect(copy.result).toBe("failed");
    expect(await db().link.count({ where: { ownerId: OWNER, destination: { contains: "paypa1" } } })).toBe(0);
  });

  it("keeps to the limits, and still finds links that exist", async () => {
    const [made] = await shorten([{ url: site("limit") }]);
    for (const rule of ["createMinute", "createDay", "mcpDay"]) {
      limits.blocked = new Set([rule]);
      expect((await shorten([{ url: site("limit-new") }]))[0].result).toBe("failed");
      expect((await shorten([{ url: site("limit") }]))[0]).toMatchObject({ result: "already existed", name: made.name });
    }
    expect(await countTo(site("limit-new"))).toBe(0);
    // Whoever is over a limit cannot use up our share of Google's checks.
    expect(google.asked).toBe(1);
  });

  it("saves nothing until every check has said yes, however slow", async () => {
    google.slow = 300;
    limits.late = true;
    limits.blocked = new Set(["createMinute"]);
    expect((await shorten([{ url: site("order") }]))[0].result).toBe("failed");
    limits.blocked.clear();
    google.threat = "MALWARE";
    expect((await shorten([{ url: site("order") }]))[0].result).toBe("failed");
    expect(await countTo(site("order"))).toBe(0);
  });

  it("makes one link when the same request arrives several times at once", async () => {
    google.slow = 200;
    const wish = { url: site("race"), suggested_name: `${run}-race` };
    const answers = (await Promise.all(Array.from({ length: 6 }, () => shorten([wish])))).flat();
    expect(await countTo(site("race"))).toBe(1);
    expect(answers.filter(({ result }) => result === "created")).toHaveLength(1);
    expect(answers.filter(({ result }) => result === "already existed")).toHaveLength(5);
    expect(new Set(answers.map(({ name }) => name)).size).toBe(1);
    expect(limits.used).toBe(1);
  });

  it("makes one link when two different names are suggested at once", async () => {
    google.slow = 200;
    await Promise.all([shorten([{ url: site("race-2") }]), shorten([{ url: site("race-2"), suggested_name: `${run}-r2` }])]);
    expect(await countTo(site("race-2"))).toBe(1);
  });

  it("gives a chosen name to one of two requests at once, and counts one", async () => {
    google.slow = 200;
    const name = `${run}-chosen`;
    const both = (await Promise.all([1, 2].map((n) => shorten([{ url: site(`chosen-${n}`), exact_name: name }])))).flat();
    expect(both.map(({ result }) => result).sort()).toEqual(["created", "failed"]);
    expect(limits.used).toBe(1);
  });

  it("takes a request for one more link that is sent again as a retry", async () => {
    await shorten([{ url: site("again") }]);
    const wish = { url: site("again"), new_link: true };
    const [second] = await shorten([wish]);
    const [retry] = await shorten([wish]);
    expect(retry).toMatchObject({ result: "already existed", name: second.name });
    expect(retry.note).toContain("another name");
    expect((await shorten([{ ...wish, suggested_name: `${run}-more` }]))[0].result).toBe("created");
    // Two in one message are wanted, and a retry of that message finds both.
    const twice = [{ ...wish, suggested_name: `${run}-pair` }, { ...wish, suggested_name: `${run}-pair` }];
    const pair = await shorten(twice);
    expect(pair.map(({ result }) => result)).toEqual(["created", "created"]);
    expect((await shorten(twice)).map(({ name }) => name)).toEqual(pair.map(({ name }) => name));
    // Later, the same words mean one more link again.
    await db().link.updateMany({ where: { ownerId: OWNER, destination: site("again") }, data: { createdAt: new Date(Date.now() - 5 * 60_000) } });
    expect((await shorten([wish]))[0].result).toBe("created");
  });

  it("makes a new link after the old one was deleted or now leads elsewhere", async () => {
    const [first] = await shorten([{ url: site("moved") }]);
    await db().link.updateMany({ where: { code: first.name }, data: { deletedAt: new Date() } });
    const [second] = await shorten([{ url: site("moved") }]);
    expect(second.result).toBe("created");
    const [third] = await shorten([{ url: site("moved-2") }]);
    await db().link.updateMany({ where: { code: third.name }, data: { destination: site("elsewhere") } });
    expect((await shorten([{ url: site("moved-2") }]))[0]).toMatchObject({ result: "created", destination: site("moved-2") });
  });

  it("uses up no limit when it makes nothing, except for an address Google lists", async () => {
    await shorten([{ url: site("free"), exact_name: `${run}-free` }]);
    limits.used = 0;
    await shorten([{ url: site("free") }]);
    await shorten([{ url: site("free-2"), exact_name: `${run}-free` }]);
    await shorten([{ url: "https://paypa1.com/login" }]);
    expect(limits.used).toBe(0);
    google.threat = "MALWARE";
    await shorten([{ url: site("free-3") }]);
    expect(limits.used).toBe(1);
  });

  it("says so when the cache could not be cleared", async () => {
    limits.cacheDown = true;
    const [made] = await shorten([{ url: site("cache"), suggested_name: `${run}-cache` }]);
    expect(made.result).toBe("created");
    expect(made.note).toContain("up to a minute");
  });
});

describe("finding and listing", () => {
  beforeAll(async () => {
    await db().link.createMany({
      data: [
        { ownerId: OWNER, code: `${run}-find-cv`, destination: site("find/resume.pdf"), tags: ["job hunt"] },
        { ownerId: OWNER, code: `${run}-find-shop`, destination: site("find/100%_off") },
        { ownerId: OWNER, code: `${run}-find-gone`, destination: site("find/deleted-one"), deletedAt: new Date() },
        { ownerId: OTHER, code: `${run}-find-secret`, destination: site("find/secret-of-other") },
      ],
    });
  });
  const find = async (query: string, user = OWNER) => (await call("find_links", { query }, user)).data as { match: string; links: Result[] };

  it("tells one clear match from several and none", async () => {
    expect(await find("RESUME")).toMatchObject({ match: "one", links: [{ name: `${run}-find-cv` }] });
    expect((await find(`${run} find`)).match).toBe("several");
    expect(await find("nothing-like-this")).toMatchObject({ match: "none", links: [] });
    // The full name is clear, also when other names contain it.
    await db().link.create({ data: { ownerId: OWNER, code: `${run}-find-cv-old`, destination: site("find/old") } });
    const exact = await find(`${run}-find-cv`);
    expect(exact.match).toBe("one");
    expect(exact.links[0].name).toBe(`${run}-find-cv`);
  });

  it("takes % and _ as plain letters", async () => {
    expect((await find("100%_off")).links).toHaveLength(1);
    expect((await find("%")).links.map(({ name }) => name)).toEqual([`${run}-find-shop`]);
  });

  it("never shows deleted links or those of someone else", async () => {
    expect((await find("deleted-one")).match).toBe("none");
    expect((await find("secret-of-other")).match).toBe("none");
    expect((await find("secret-of-other", OTHER)).match).toBe("one");
  });

  it("lists every link once over many pages", async () => {
    // Made in the same moment, which is where a careless cursor skips or repeats.
    const createdAt = new Date(Date.now() - 60_000);
    await db().link.createMany({
      data: Array.from({ length: 9 }, (_, i) => ({ ownerId: OWNER, code: `${run}-page-${i}`, destination: site(`page-${i}`), createdAt })),
    });
    const seen: string[] = [];
    let cursor: string | undefined;
    do {
      const { data } = await call("list_links", { limit: 4, ...(cursor && { cursor }) });
      seen.push(...(data.links as Result[]).map(({ name }) => name));
      cursor = data.next_cursor as string | undefined;
    } while (cursor);
    expect(new Set(seen).size).toBe(seen.length);
    expect(seen).toHaveLength(await db().link.count({ where: { ownerId: OWNER, deletedAt: null } }));
    expect((await call("list_links", { cursor: "nonsense" })).error).toBe(true);
  });
});

describe("one link", () => {
  const name = `${run}-one`;
  let id: string;
  beforeAll(async () => {
    ({ id } = await db().link.create({ data: { ownerId: OWNER, code: name, destination: site("one"), totalClicks: 12 } }));
    const day = new Date(new Date().toISOString().slice(0, 10));
    await db().dailyStat.createMany({
      data: [
        { linkId: id, day, clicks: 5, visitors: 3, bots: 2 },
        { linkId: id, day: new Date(day.getTime() - 10 * 86_400_000), clicks: 7, visitors: 7 },
      ],
    });
  });
  const isOff = async () => (await db().link.findUniqueOrThrow({ where: { id } })).disabledAt !== null;

  it("shows its numbers", async () => {
    const { data } = await call("get_link_stats", { link: name, days: 7 });
    expect(data).toMatchObject({ days: 7, clicks: 5, clicks_in_period_before: 7, bot_visits: 2, visitors_per_day_with_clicks: 3 });
    expect((await call("get_link_stats", { link: name })).data).toMatchObject({ days: 30, clicks: 12 });
    expect((await call("get_link_stats", { link: name, days: 8 })).error).toBe(true);
  });

  it("gives a QR code as a picture", async () => {
    const { content, data } = await call("get_qr_code", { link: name.toUpperCase() });
    const image = content.find(({ type }) => type === "image");
    expect(image?.mimeType).toBe("image/png");
    expect(Buffer.from(image?.data ?? "", "base64").subarray(1, 4).toString()).toBe("PNG");
    expect(data.warning).toBeUndefined();
  });

  it("goes off and on again, and says when nothing changed", async () => {
    const off = await call("turn_link_off", { link: name });
    expect(off.data).toMatchObject({ link: { name, status: "off" } });
    expect(await isOff()).toBe(true);
    expect(cleared.at(-1)).toBe(name);
    expect((await call("turn_link_off", { link: name })).text).toContain("already turned off");
    expect((await call("get_qr_code", { link: name })).data.warning).toContain("opens nothing");
    expect((await call("turn_link_on", { link: name })).data).toMatchObject({ link: { status: "on" } });
    expect(await isOff()).toBe(false);
  });

  it("says when a link that is on again still does not open", async () => {
    const code = `${run}-late`;
    await db().link.create({ data: { ownerId: OWNER, code, destination: site("late"), disabledAt: new Date(), expiresAt: new Date(Date.now() - 1000) } });
    expect((await call("turn_link_on", { link: code })).text).toContain("still does not open: expired");
  });

  it("keeps everyone else out, with the same answer as for a name that does not exist", async () => {
    for (const tool of ["get_link_stats", "get_qr_code", "turn_link_off", "turn_link_on"]) {
      const theirs = await call(tool, { link: name }, OTHER);
      expect(theirs.error).toBe(true);
      expect(theirs.text).toBe((await call(tool, { link: "no-such-name-at-all" }, OTHER)).text);
    }
    expect(await isOff()).toBe(false);
  });

  it("cannot open a link that an admin disabled", async () => {
    const code = `${run}-admin`;
    const made = await db().link.create({ data: { ownerId: OWNER, code, destination: site("admin"), blockedAt: new Date() } });
    for (const tool of ["turn_link_on", "turn_link_off"]) expect((await call(tool, { link: code })).error).toBe(true);
    expect((await db().link.findUniqueOrThrow({ where: { id: made.id } })).blockedAt).not.toBeNull();
  });

  it("stops changes over the limit", async () => {
    limits.blocked.add("change");
    expect((await call("turn_link_off", { link: name })).error).toBe(true);
    expect(await isOff()).toBe(false);
  });
});

it("never shows password hashes, owner IDs or the text of an unexpected error", async () => {
  const code = `${run}-hash`;
  await db().link.create({ data: { ownerId: OWNER, code, destination: site("hash"), passwordHash: "scrypt-secret" } });
  const { text } = await call("find_links", { query: code });
  expect(text).toContain('"has_password":true');
  expect(text).not.toContain("scrypt-secret");
  expect(text).not.toContain(OWNER);
  limits.down = true;
  expect(await rpc("tools/list", {})).toMatchObject({ error: { message: expect.not.stringContaining("10.0.0.1") as string } });
});
