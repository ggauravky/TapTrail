import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const who = vi.hoisted(() => ({ id: "", space: "", paused: false, admin: false }));
const tag = vi.hoisted(() => Math.random().toString(36).slice(2, 10).replaceAll(/[^a-z0-9]/g, "x"));
const cleared = vi.hoisted(() => ({ codes: [] as string[] }));

vi.mock("next/server", () => ({ after: (task: () => Promise<unknown>) => void task() }));
vi.mock("next/cache", () => ({ io: async () => {}, revalidatePath: () => {}, revalidateTag: () => {}, updateTag: () => {} }));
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
vi.mock("@/lib/security/pauses", async (original) => ({ ...(await original<typeof import("@/lib/security/pauses")>()), isPaused: async () => who.paused }));
vi.mock("@/lib/links/cache", () => ({
  updateCache: async (codes: string[], closed: boolean) => (closed && cleared.codes.push(...codes), true),
  blockCache: async (codes: string[]) => (cleared.codes.push(...codes), true),
}));
vi.mock("@/lib/admin/access", () => ({
  requireAdmin: async () => {
    if (!who.admin) throw new Error("404");
    return { id: who.id, email: "admin@example.test" };
  },
}));
vi.mock("@/lib/bio/cache", () => ({ refreshPages: async () => true }));

import { makeTeamOwner, revokeApiToken, setTeamBlocked } from "@/lib/admin/actions";
import { apiOverview, searchTokens } from "@/lib/admin/api";
import { searchLinks } from "@/lib/admin/queries";
import { searchTeams } from "@/lib/admin/teams";
import { stopAccount } from "@/lib/accounts/delete";
import { createToken } from "@/lib/api/actions";
import { findToken } from "@/lib/api/caller";
import { saveCampaign } from "@/lib/campaigns/actions";
import { db } from "@/lib/db";
import { acceptInvite, changeRole, closeTeam, createTeam, inviteMember, leaveTeam, removeMember, renameTeam, withdrawInvite } from "@/lib/teams/actions";
import { lockTeam, teamsThatNeed } from "@/lib/teams/change";
import { myTeams, readInvite, readTeam } from "@/lib/teams/queries";
import { actingSpace, Denied, hold, requireSpace, teamSpace } from "@/lib/teams/space";

const ids = { MAYA: `test_team_maya_${tag}`, BEN: `test_team_ben_${tag}`, EVE: `test_team_eve_${tag}`, ZOE: `test_team_zoe_${tag}` };
const all = Object.values(ids);
const mail = (id: string) => `${id}@example.test`.toLowerCase();
const made: string[] = [];
const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
};
const as = (id: string, space = "") => Object.assign(who, { id, space });
async function team(owner: string, name = "Café") {
  as(owner);
  const reply = await createTeam({}, form({ name, requestKey: randomUUID() }));
  expect(reply).toMatchObject({ ok: true });
  made.push(reply.id!);
  return reply.id!;
}
const codeOf = (link = "") => link.split("/").at(-1)!;
async function invite(teamId: string, owner: string, person: string, role = "EDITOR") {
  as(owner);
  const reply = await inviteMember(teamId, {}, form({ email: mail(person), role }));
  expect(reply).toMatchObject({ ok: true });
  return codeOf(reply.link);
}
async function add(teamId: string, owner: string, person: string, role = "EDITOR") {
  const code = await invite(teamId, owner, person, role);
  as(person);
  expect(await acceptInvite(code)).toMatchObject({ ok: true, id: teamId });
}
/** Every test starts without teams, because a person can be in only five. */
const fresh = () => db().teamMember.updateMany({ where: { userId: { in: all } }, data: { removedAt: new Date() } });

beforeAll(async () => {
  await db().user.createMany({ data: all.map((id) => ({ id })) });
  await db().authUser.createMany({ data: all.map((id) => ({ id, name: id.split("_")[2], email: mail(id), emailVerified: id !== ids.ZOE })) });
});
afterAll(async () => {
  await db().link.deleteMany({ where: { ownerId: { in: made } } });
  await db().campaign.deleteMany({ where: { ownerId: { in: made } } });
  await db().user.deleteMany({ where: { id: { in: [...all, ...made] } } });
  await db().authUser.deleteMany({ where: { id: { in: all } } });
});

describe("making a team", () => {
  it("gives the maker the team, once for each form", async () => {
    await fresh();
    as(ids.MAYA);
    const wish = { name: "  Riverside   Café ", requestKey: randomUUID() };
    const replies = await Promise.all([createTeam({}, form(wish)), createTeam({}, form(wish))]);
    made.push(replies[0].id!);
    expect(replies[0]).toMatchObject({ ok: true, name: "Riverside Café" });
    expect(replies[1].id).toBe(replies[0].id);
    expect(await myTeams(ids.MAYA)).toEqual([{ id: replies[0].id, name: "Riverside Café", role: "OWNER" }]);
    as(ids.EVE);
    expect((await createTeam({}, form(wish))).ok).toBeUndefined();
  });

  it("needs a name, and stops at five, also for forms sent together", async () => {
    await fresh();
    as(ids.MAYA);
    expect((await createTeam({}, form({ name: " ", requestKey: randomUUID() }))).error).toContain("name");
    expect((await createTeam({}, form({ name: "x".repeat(41), requestKey: randomUUID() }))).error).toContain("name");
    const replies = await Promise.all(Array.from({ length: 7 }, () => createTeam({}, form({ name: "Many", requestKey: randomUUID() }))));
    made.push(...replies.flatMap((reply) => reply.id ?? []));
    expect(replies.filter((reply) => reply.ok)).toHaveLength(5);
  });

  it("waits while an admin has paused teams", async () => {
    await fresh();
    const id = await team(ids.MAYA);
    who.paused = true;
    try {
      expect((await createTeam({}, form({ name: "No", requestKey: randomUUID() }))).message).toContain("paused");
      expect((await inviteMember(id, {}, form({ email: mail(ids.BEN), role: "VIEWER" }))).message).toContain("paused");
      expect(await leaveTeam(id)).toMatchObject({ message: expect.stringContaining("needs an owner") });
    } finally {
      who.paused = false;
    }
  });
});

describe("invites", () => {
  it("work once, and only for the invited address", async () => {
    await fresh();
    const id = await team(ids.MAYA);
    const code = await invite(id, ids.MAYA, ids.BEN);
    const row = await db().teamInvite.findFirstOrThrow({ where: { teamId: id } });
    expect(row.hash).not.toContain(code);
    as(ids.EVE);
    expect((await acceptInvite(code)).message).toContain("another Google account");
    expect(await readInvite(ids.EVE, mail(ids.EVE), row.hash)).toMatchObject({ yours: false, invited: "t•••@example.test", member: null });
    as(ids.BEN);
    const replies = await Promise.all([acceptInvite(code), acceptInvite(code)]);
    expect(replies.filter((reply) => reply.ok).length).toBeGreaterThan(0);
    expect(await db().teamMember.count({ where: { teamId: id } })).toBe(2);
    expect(await readInvite(ids.BEN, mail(ids.BEN), row.hash)).toMatchObject({ member: id });
    expect(await readInvite(ids.EVE, mail(ids.EVE), row.hash)).toBeNull();
    // Used up: after a removal the same link opens nothing.
    as(ids.MAYA);
    expect((await removeMember(id, ids.BEN)).ok).toBe(true);
    as(ids.BEN);
    expect((await acceptInvite(code)).ok).toBeUndefined();
  });

  it("do not work when withdrawn, replaced, too old or without a verified address", async () => {
    await fresh();
    const id = await team(ids.MAYA);
    const first = await invite(id, ids.MAYA, ids.BEN);
    const second = await invite(id, ids.MAYA, ids.BEN, "VIEWER");
    as(ids.BEN);
    expect((await acceptInvite(first)).ok).toBeUndefined();
    as(ids.MAYA);
    const open = (await readTeam(ids.MAYA, id))!.invites;
    expect(open).toHaveLength(1);
    expect((await withdrawInvite(id, open[0].id)).ok).toBe(true);
    as(ids.BEN);
    expect((await acceptInvite(second)).ok).toBeUndefined();
    const third = await invite(id, ids.MAYA, ids.BEN);
    await db().teamInvite.updateMany({ where: { teamId: id, revokedAt: null }, data: { expiresAt: new Date(Date.now() - 1000) } });
    as(ids.BEN);
    expect((await acceptInvite(third)).ok).toBeUndefined();
    const fourth = await invite(id, ids.MAYA, ids.ZOE);
    as(ids.ZOE);
    expect((await acceptInvite(fourth)).ok).toBeUndefined();
    expect((await acceptInvite("nonsense")).ok).toBeUndefined();
  });

  it("refuse a bad address, a member and a full team", async () => {
    await fresh();
    const id = await team(ids.MAYA);
    await add(id, ids.MAYA, ids.BEN);
    as(ids.MAYA);
    expect((await inviteMember(id, {}, form({ email: "maya", role: "EDITOR" }))).error).toContain("address");
    expect((await inviteMember(id, {}, form({ email: mail(ids.BEN).toUpperCase(), role: "EDITOR" }))).error).toContain("already");
    expect((await inviteMember(id, {}, form({ email: "new@example.test", role: "ADMIN" }))).message).toContain("Choose");
    await db().teamInvite.createMany({ data: Array.from({ length: 18 }, (_, at) => ({ teamId: id, email: `p${at}@example.test`, role: "VIEWER" as const, hash: `${tag}${at}`.padStart(64, "0"), invitedBy: ids.MAYA, expiresAt: new Date(Date.now() + 1e6) })) });
    expect((await inviteMember(id, {}, form({ email: "new@example.test", role: "EDITOR" }))).message).toContain("20 people");
  });
});

describe("roles", () => {
  it("only owners change a team, and outsiders learn nothing", async () => {
    await fresh();
    const id = await team(ids.MAYA);
    await add(id, ids.MAYA, ids.BEN);
    for (const person of [ids.BEN, ids.EVE]) {
      as(person);
      for (const reply of [
        await renameTeam(id, {}, form({ name: "Mine" })),
        await inviteMember(id, {}, form({ email: "x@example.test", role: "OWNER" })),
        await changeRole(id, person, "OWNER"),
        await removeMember(id, ids.MAYA),
        await closeTeam(id, "Café"),
        await withdrawInvite(id, randomUUID()),
      ]) expect(reply.ok).toBeUndefined();
    }
    expect(await readTeam(ids.EVE, id)).toBeNull();
    const seen = (await readTeam(ids.BEN, id))!;
    expect(seen).toMatchObject({ name: "Café", invites: [], history: [] });
    expect(seen.members.every((member) => member.email === null)).toBe(true);
    const full = (await readTeam(ids.MAYA, id))!;
    expect(full.members.map((member) => member.email)).toEqual([mail(ids.MAYA), mail(ids.BEN)]);
    expect(full.history.map((event) => event.did)).toEqual(["joined", "invited someone", "made the team"]);
  });

  it("count at once, also while someone is at work", async () => {
    await fresh();
    const id = await team(ids.MAYA);
    await add(id, ids.MAYA, ids.BEN);
    as(ids.BEN, id);
    expect((await saveCampaign(null, {}, form({ name: "Spring" }))).ok).toBe(true);
    const space = (await teamSpace(ids.BEN, id))!;
    as(ids.MAYA);
    expect((await changeRole(id, ids.BEN, "VIEWER")).ok).toBe(true);
    // The page was opened as an editor; the write asks again.
    await expect(db().$transaction((tx) => hold(tx, space))).rejects.toBeInstanceOf(Denied);
    as(ids.BEN, id);
    expect(await actingSpace()).toHaveProperty("refused");
    expect((await saveCampaign(null, {}, form({ name: "Summer" }))).ok).toBeUndefined();
    await expect(requireSpace("edit")).rejects.toThrow("/dashboard/teams?lost=role");
    as(ids.MAYA);
    await removeMember(id, ids.BEN);
    as(ids.BEN, id);
    await expect(requireSpace()).rejects.toThrow("/dashboard/teams?lost=team");
    expect(await db().campaign.count({ where: { ownerId: id } })).toBe(1);
  });

  it("a removal waits for a write that has begun, and a write waits for a removal", async () => {
    await fresh();
    const id = await team(ids.MAYA);
    await add(id, ids.MAYA, ids.BEN);
    const space = (await teamSpace(ids.BEN, id))!;
    const order: string[] = [];
    let begun = () => {};
    const started = new Promise<void>((resolve) => (begun = resolve));
    const write = db().$transaction(async (tx) => {
      await hold(tx, space);
      begun();
      await new Promise((resolve) => setTimeout(resolve, 700));
      order.push("write");
    });
    await started;
    as(ids.MAYA);
    const removal = removeMember(id, ids.BEN).then((reply) => (order.push("removal"), reply));
    await Promise.all([write, removal]);
    expect(order).toEqual(["write", "removal"]);

    await add(id, ids.MAYA, ids.BEN);
    let locked = () => {};
    const ready = new Promise<void>((resolve) => (locked = resolve));
    const out = db().$transaction(async (tx) => {
      await lockTeam(tx, id);
      await tx.teamMember.update({ where: { teamId_userId: { teamId: id, userId: ids.BEN } }, data: { removedAt: new Date() } });
      locked();
      await new Promise((resolve) => setTimeout(resolve, 700));
    });
    await ready;
    await expect(db().$transaction((tx) => hold(tx, space))).rejects.toBeInstanceOf(Denied);
    await out;
  });

  it("never leave a team without an owner", async () => {
    await fresh();
    const id = await team(ids.MAYA);
    await add(id, ids.MAYA, ids.BEN, "OWNER");
    const leave = async (person: string) => {
      as(person);
      return leaveTeam(id);
    };
    // Both go at once: one of them has to stay.
    const first = leave(ids.MAYA);
    const second = leave(ids.BEN);
    const replies = await Promise.all([first, second]);
    expect(replies.filter((reply) => reply.ok)).toHaveLength(1);
    const [owner] = await db().teamMember.findMany({ where: { teamId: id, removedAt: null } });
    expect(owner.role).toBe("OWNER");
    as(owner.userId);
    expect((await changeRole(id, owner.userId, "VIEWER")).message).toContain("needs an owner");
    expect((await leaveTeam(id)).message).toContain("needs an owner");
  });

  it("API keys of a team stop with the owner who made them, for good", async () => {
    await fresh();
    const id = await team(ids.MAYA);
    await add(id, ids.MAYA, ids.BEN, "OWNER");
    as(ids.BEN, id);
    const { key } = await createToken({}, form({ name: "Site", access: "write", days: "90" }));
    expect(await findToken(key!)).toMatchObject({ space: { id, userId: ids.BEN } });
    as(ids.MAYA);
    await changeRole(id, ids.BEN, "EDITOR");
    expect(await findToken(key!)).toBeNull();
    await changeRole(id, ids.BEN, "OWNER");
    expect(await findToken(key!)).toBeNull();
  });
});

describe("the end of a team", () => {
  const link = (ownerId: string) => db().link.create({ data: { ownerId, code: `t${tag}${Math.random().toString(36).slice(2, 7)}`, destination: "https://example.com/", host: "example.com" } });

  it("stops its links and keeps them", async () => {
    await fresh();
    const id = await team(ids.MAYA);
    await add(id, ids.MAYA, ids.BEN);
    const { code } = await link(id);
    as(ids.MAYA);
    expect((await closeTeam(id, "other")).message).toContain("Type the name");
    expect((await closeTeam(id, "café")).ok).toBe(true);
    expect(cleared.codes).toContain(code);
    expect(await db().link.findFirst({ where: { code }, select: { owner: { select: { deletedAt: true } } } })).toMatchObject({ owner: { deletedAt: expect.any(Date) } });
    expect(await teamSpace(ids.BEN, id)).toBeNull();
    expect(await myTeams(ids.MAYA)).toEqual([]);
    expect((await closeTeam(id, "café")).ok).toBeUndefined();
  });

  it("comes with the last account, but never under other members", async () => {
    await fresh();
    const alone = await team(ids.EVE, "Alone");
    const shared = await team(ids.EVE, "Shared");
    await add(shared, ids.EVE, ids.BEN);
    const { code } = await link(alone);
    expect(await teamsThatNeed(ids.EVE)).toEqual(["Shared"]);
    await expect(stopAccount(ids.EVE)).rejects.toThrow("without an owner");
    expect(await db().user.findUnique({ where: { id: ids.EVE } })).toMatchObject({ deletedAt: null });
    as(ids.EVE);
    await changeRole(shared, ids.BEN, "OWNER");
    await stopAccount(ids.EVE);
    await stopAccount(ids.EVE);
    expect(cleared.codes).toContain(code);
    expect(await db().team.findUnique({ where: { id: alone } })).toMatchObject({ closedAt: expect.any(Date) });
    expect(await db().team.findUnique({ where: { id: shared } })).toMatchObject({ closedAt: null });
    expect(await db().teamMember.count({ where: { userId: ids.EVE, removedAt: null } })).toBe(0);
  });
});

describe("names in the history", () => {
  it("are looked up, so a deleted account leaves no address", async () => {
    await fresh();
    const id = await team(ids.MAYA);
    await add(id, ids.MAYA, ids.BEN);
    as(ids.MAYA);
    await changeRole(id, ids.BEN, "VIEWER");
    const row = await db().teamEvent.findFirstOrThrow({ where: { teamId: id, action: "role" } });
    expect(row.detail).not.toContain("@");
    expect((await readTeam(ids.MAYA, id))!.history[0].detail).toBe("ben, Editor to Viewer");
  });
});

describe("the admin panel", () => {
  const asAdmin = async <T>(run: () => Promise<T>): Promise<T> => {
    as(ids.ZOE);
    who.admin = true;
    try {
      return await run();
    } finally {
      who.admin = false;
    }
  };
  afterAll(() => db().adminAction.deleteMany({ where: { adminId: ids.ZOE } }));

  it("finds teams and their keys, and names them as owners of links", async () => {
    await fresh();
    const id = await team(ids.MAYA, `Desk ${tag}`);
    await add(id, ids.MAYA, ids.BEN);
    as(ids.MAYA, id);
    await createToken({}, form({ name: "Site", access: "read", days: "30" }));
    const { code } = await db().link.create({ data: { ownerId: id, code: `a${tag}`, destination: "https://example.com/", host: "example.com" } });
    for (const query of [tag, mail(ids.BEN), id]) {
      const { teams } = await searchTeams(query, "all", "");
      expect(teams.find((entry) => entry.id === id)).toMatchObject({ state: "open", links: 1, keys: 1, members: [{ role: "OWNER" }, { role: "EDITOR" }] });
    }
    expect((await searchLinks(code, "all", "", "")).links[0].owner).toEqual({ id, email: `Desk ${tag} (team)` });
    expect((await searchTokens(`Desk ${tag}`, 30, "")).tokens).toMatchObject([{ name: "Site", state: "active", canWrite: false }]);
    expect((await apiOverview(30)).keys).toBeGreaterThan(0);
  });

  it("blocks a team, gives it an owner and revokes a key, and writes it down", async () => {
    await fresh();
    const id = await team(ids.MAYA);
    await add(id, ids.MAYA, ids.BEN);
    as(ids.MAYA, id);
    const { key } = await createToken({}, form({ name: "Site", access: "read", days: "30" }));
    for (const run of [() => setTeamBlocked(id, true), () => makeTeamOwner(id, ids.BEN), () => revokeApiToken(randomUUID())]) await expect(run()).rejects.toThrow("404");
    await asAdmin(() => setTeamBlocked(id, true));
    expect(await findToken(key!)).toBe("blocked");
    await asAdmin(() => setTeamBlocked(id, false));
    expect(await findToken(key!)).toMatchObject({ space: { id } });
    expect((await asAdmin(() => makeTeamOwner(id, ids.EVE))).ok).toBe(false);
    expect((await asAdmin(() => makeTeamOwner(id, ids.BEN))).ok).toBe(true);
    expect((await teamSpace(ids.BEN, id))?.role).toBe("OWNER");
    const token = await db().apiToken.findFirstOrThrow({ where: { ownerId: id } });
    expect((await asAdmin(() => revokeApiToken(token.id))).ok).toBe(true);
    expect(await findToken(key!)).toBeNull();
    const log = await db().adminAction.findMany({ where: { adminId: ids.ZOE }, orderBy: { id: "asc" }, select: { action: true } });
    expect(log.map(({ action }) => action)).toEqual(["team.block", "team.unblock", "team.owner", "token.revoke"]);
  });
});
