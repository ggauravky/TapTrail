import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const who = vi.hoisted(() => ({ id: "", space: "" }));
const tag = vi.hoisted(() => Math.random().toString(36).slice(2, 10).replaceAll(/[^a-z0-9]/g, "x"));
/** How many new links the limit still allows. */
const limit = vi.hoisted(() => ({ left: Infinity }));
const google = vi.hoisted(() => ({ bad: "" }));

vi.mock("next/server", () => ({ after: () => {} }));
vi.mock("next/cache", () => ({ io: async () => {}, revalidatePath: () => {} }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-real-ip": "203.0.113.82", ...(who.space && { cookie: `space=${who.space}` }) }) }));
vi.mock("@/lib/auth", () => ({ requireUserId: async () => who.id, currentUserId: async () => who.id || null }));
vi.mock("@/lib/security/safe-browsing", async (load) => ({ ...(await load<object>()), findThreat: async (url: string) => (google.bad && url.includes(google.bad) ? "MALWARE" : null) }));
vi.mock("@/lib/links/cache", () => ({ updateCache: async () => true }));
vi.mock("@/lib/security/rate-limit", async (load) => ({
  ...(await load<typeof import("@/lib/security/rate-limit")>()),
  allowed: async () => true,
  usedUp: async () => false,
  giveBack: async () => void limit.left++,
  takeAll: async (rules: string[]) => (limit.left-- > 0 ? null : rules[0]),
}));

import { GET as result } from "@/app/api/imports/[id]/route";
import { db } from "@/lib/db";
import { cancelImport, checkRows, runBatch, startImport } from "@/lib/imports/actions";
import type { FileRow } from "@/lib/imports/parse";
import { recentImports } from "@/lib/imports/queries";

const ids = { MAYA: `test_import_maya_${tag}`, EVE: `test_import_eve_${tag}`, TEAM: `team_${crypto.randomUUID()}` };
const all = Object.values(ids);
const as = (id: string, space = "") => Object.assign(who, { id, space });
const code = (name: string) => `${name}-${tag}`;
const row = (line: number, change: Partial<FileRow> = {}): FileRow => ({ line, destination: `https://row${line}.example/`, name: "", tags: [], expires: "", limit: "", ...change });
const many = (count: number, from = 2) => Array.from({ length: count }, (_, at) => row(from + at));
const start = async (rows: FileRow[], more: { requestKey?: string; campaignId?: string | null } = {}) => {
  const reply = await startImport({ requestKey: crypto.randomUUID(), fileName: "links.csv", campaignId: null, rows, ...more }, who.space);
  if (!("id" in reply)) throw new Error(reply.message);
  return reply.id;
};
const step = async (id: string) => {
  const reply = await runBatch(id);
  if (!("progress" in reply)) throw new Error(reply.message);
  return { ...reply.progress, message: reply.message };
};
const finish = async (id: string) => {
  let last = await step(id);
  while (last.state === "waiting" && !last.message) last = await step(id);
  return last;
};
const problems = async (rows: FileRow[]) => {
  const reply = await checkRows(rows, who.space);
  if (!("problems" in reply)) throw new Error(reply.message);
  return new Map(reply.problems);
};

beforeAll(async () => {
  await db().user.createMany({ data: all.map((id) => ({ id })) });
  await db().team.create({ data: { id: ids.TEAM, name: "Shop", createdBy: ids.MAYA, members: { create: [{ userId: ids.MAYA, role: "EDITOR" }, { userId: ids.EVE, role: "VIEWER" }] } } });
  await db().link.create({ data: { ownerId: ids.EVE, code: code("taken"), destination: "https://eve.example/", host: "eve.example" } });
  await db().blockedDomain.create({ data: { domain: `bad-${tag}.example` } as never });
});
beforeEach(() => {
  as(ids.MAYA);
  limit.left = Infinity;
  google.bad = "";
});
afterAll(async () => {
  await db().blockedDomain.deleteMany({ where: { domain: `bad-${tag}.example` } });
  await db().team.deleteMany({ where: { id: ids.TEAM } });
  await db().user.deleteMany({ where: { id: { in: all } } });
});

it("finds the problem of every row, and saves nothing", async () => {
  const found = await problems([
    row(2), row(3, { destination: "" }), row(4, { destination: "http://10.0.0.1/" }), row(5, { destination: "javascript:alert(1)" }), row(6, { destination: `https://x.bad-${tag}.example/` }),
    row(7, { destination: "https://paypa1.com/" }), row(8, { name: code("TAKEN") }), row(9, { name: code("new") }), row(10, { name: code("NEW") }), row(11, { name: "admin" }),
    row(12, { expires: "01/05/2027" }), row(13, { expires: "2001-01-01T00:00:00.000Z" }), row(14, { limit: "many" }), row(15, { tags: ["x".repeat(31)] }), { ...row(2), line: 16 }, row(17, { expires: "2099-01-01T00:00:00.000Z", limit: "5", tags: ["a"] }),
  ]);
  expect([...found.keys()].toSorted((a, b) => a - b)).toEqual([3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15, 16]);
  expect(found.get(7)).toMatch(/looks like a copy|imitates/);
  expect(found.get(8)).toMatch(/taken/);
  expect(found.get(10)).toBe("Row 9 has the same name.");
  expect(found.get(12)).toMatch(/2027-05-01 18:00/);
  expect(found.get(16)).toBe("The same as row 2.");
  expect(await db().import.count({ where: { ownerId: ids.MAYA } })).toBe(0);
});

it("refuses rows that no browser of ours sends", async () => {
  for (const rows of [[], [row(2), row(2)], many(501), [{ ...row(2), extra: 1 }], [{ line: "2" }], null]) expect(await checkRows(rows as never, ""), JSON.stringify(rows)?.slice(0, 60)).toHaveProperty("message");
});

describe("making links", () => {
  it("goes in steps, and keeps what rows say", async () => {
    const campaign = await db().campaign.create({ data: { ownerId: ids.MAYA, name: "Upload" } });
    const id = await start([row(2, { name: code("first"), tags: ["Menu"], expires: "2099-01-01T00:00:00.000Z", limit: "7" }), row(3, { destination: "nonsense" }), ...many(28, 4)], { campaignId: campaign.id });
    expect(await step(id)).toMatchObject({ state: "waiting", total: 30, made: 25, failed: 1 });
    expect(await step(id)).toMatchObject({ state: "done", total: 30, made: 29, failed: 1 });
    expect(await db().link.findUnique({ where: { code: code("first") } })).toMatchObject({ ownerId: ids.MAYA, destination: "https://row2.example/", tags: ["menu"], clickLimit: 7, campaignId: campaign.id, host: "row2.example" });
    expect(await step(id)).toMatchObject({ state: "done", made: 29 });
    expect(await db().link.count({ where: { campaignId: campaign.id } })).toBe(29);
  });
  it("never makes a row twice: two tabs, a button pressed twice, a step that was cut off", async () => {
    const requestKey = crypto.randomUUID();
    const rows = many(12, 100);
    const made = await Promise.all([start(rows, { requestKey }), start(rows, { requestKey })]);
    expect(new Set(made).size).toBe(1);
    const [id] = made;
    await Promise.all([runBatch(id), runBatch(id), runBatch(id)]);
    await finish(id);
    const count = () => db().link.count({ where: { ownerId: ids.MAYA, destination: { in: rows.map(({ destination }) => destination) } } });
    expect(await count()).toBe(12);
    // As if the server stopped after making the links and before writing that down.
    await db().importRow.updateMany({ where: { importId: id }, data: { linkId: null, code: null, doneAt: null } });
    await db().import.update({ where: { id }, data: { finishedAt: null } });
    expect(await finish(id)).toMatchObject({ state: "done", made: 12 });
    expect(await count()).toBe(12);
  });
  it("waits at the limit of the day, and goes on later", async () => {
    const id = await start(many(10, 200));
    limit.left = 4;
    const first = await finish(id);
    expect(first).toMatchObject({ state: "waiting", made: 4, failed: 0 });
    expect(first.message).toMatch(/500 new links from files/);
    limit.left = Infinity;
    expect(await finish(id)).toMatchObject({ state: "done", made: 10, message: undefined });
  });
  it("asks Google about every address", async () => {
    google.bad = "row301";
    const id = await start(many(3, 300));
    expect(await finish(id)).toMatchObject({ made: 2, failed: 1 });
    expect((await db().importRow.findUniqueOrThrow({ where: { importId_line: { importId: id, line: 301 } } })).problem).toMatch(/does not allow/);
  });
  it("notices a name that somebody took in between", async () => {
    const id = await start([row(400, { name: code("race") }), row(401)]);
    await db().link.create({ data: { ownerId: ids.EVE, code: code("race"), destination: "https://eve.example/", host: "eve.example" } });
    expect(await finish(id)).toMatchObject({ state: "done", made: 1, failed: 1 });
  });
  it("can be stopped for good", async () => {
    const id = await start(many(30, 500));
    await step(id);
    expect(await cancelImport(id)).toMatchObject({ progress: { state: "stopped", made: 25 } });
    expect(await step(id)).toMatchObject({ state: "stopped", made: 25 });
  });
  it("does not start when every row is wrong", async () => {
    await expect(start([row(2, { destination: "x" })])).rejects.toThrow(/nothing to make/);
  });
});

describe("who may", () => {
  it("is only the owner of the file", async () => {
    const id = await start(many(2, 600));
    as(ids.EVE);
    expect(await runBatch(id)).toHaveProperty("message");
    expect(await cancelImport(id)).toHaveProperty("message");
    expect((await result(new Request("https://taptrail.test/"), { params: Promise.resolve({ id }) })).status).toBe(404);
    expect(await recentImports(ids.EVE)).toEqual([]);
  });
  it("is an editor of the team, and no viewer", async () => {
    as(ids.MAYA, ids.TEAM);
    const id = await start(many(2, 700));
    await finish(id);
    expect(await db().link.count({ where: { ownerId: ids.TEAM, madeBy: ids.MAYA } })).toBe(2);
    as(ids.EVE, ids.TEAM);
    expect(await startImport({ requestKey: crypto.randomUUID(), fileName: "x", campaignId: null, rows: many(1) }, ids.TEAM)).toHaveProperty("message");
    expect((await result(new Request("https://taptrail.test/"), { params: Promise.resolve({ id }) })).status).toBe(200);
  });
  it("is nobody while uploads are paused", async () => {
    const id = await start(many(2, 800));
    await db().pause.upsert({ where: { name: "uploads" }, create: { name: "uploads", since: new Date() }, update: { since: new Date() } });
    try {
      expect(await runBatch(id)).toMatchObject({ message: expect.stringMatching(/paused/) });
    } finally {
      await db().pause.update({ where: { name: "uploads" }, data: { since: null } });
    }
    expect(await finish(id)).toMatchObject({ made: 2 });
  });
});

it("gives back a file that is safe to open", async () => {
  const id = await start([row(2), row(3, { destination: '=HYPERLINK("https://evil.example")' })]);
  await finish(id);
  const reply = await result(new Request("https://taptrail.test/"), { params: Promise.resolve({ id }) });
  const lines = (await reply.text()).split("\r\n");
  expect(lines[0]).toContain('"row","destination","name","short_url","result","problem"');
  expect(lines[1]).toMatch(/^"2","https:\/\/row2\.example\/","[^"]+","https?:[^"]+","made",""$/);
  expect(lines[2]).toMatch(/^"3","'=HYPERLINK/);
});
