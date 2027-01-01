"use server";

import { createHash, randomBytes, randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { siteUrl } from "@/lib/app-url";
import { requireUserId } from "@/lib/auth";
import { db } from "@/lib/db";
import { reportError } from "@/lib/errors";
import { isPaused, PAUSED } from "@/lib/security/pauses";
import { allowed } from "@/lib/security/rate-limit";
import { about, endPlace, endTeam, lockTeam, logTeam, memberOf, ownersOf, stopKeys, stopTeamLinks } from "@/lib/teams/change";
import { INVITE_DAYS, isRole, MEMBERS_MAX, roles, TEAM_NAME_MAX, TEAMS_MAX } from "@/lib/teams/roles";

export type TeamState = {
  ok?: boolean;
  message?: string;
  /** About the one text field of the form. */
  error?: string;
  id?: string;
  name?: string;
  /** The address for an invited person. This reply is the only place it ever appears. */
  link?: string;
  email?: string;
  at?: number;
};

const DAY_MS = 86_400_000;
const GONE = "You are not in this team any more, or it was closed.";
const OWNERS = "Only owners of the team can do this.";
const LAST_OWNER = "A team needs an owner. Make someone else an owner first, or close the team.";
const FULL = `A team can have ${MEMBERS_MAX} people, with open invites counted in.`;
const TOO_MANY = `You are in ${TEAMS_MAX} teams already, and that is the most. Leave one first.`;
const no = (state: string | Pick<TeamState, "message" | "error">): TeamState => ({ ...(typeof state === "string" ? { message: state } : state), at: Date.now() });
const yes = (state: TeamState = {}): TeamState => ({ ...state, ok: true, at: Date.now() });

const teamName = z.string().transform((name) => name.replace(/\s+/g, " ").replace(/\p{C}/gu, "").trim()).pipe(z.string().min(1).max(TEAM_NAME_MAX));
const isTeamId = (id: unknown): id is string => typeof id === "string" && /^team_[a-z0-9-]{36}$/.test(id);
const isPersonId = (id: unknown): id is string => typeof id === "string" && /^[\w-]{1,64}$/.test(id);
const hashOf = (code: string) => createHash("sha256").update(code).digest("hex");

/** Every action goes through here: who it is, then the limit. */
async function asPerson(run: (userId: string) => Promise<TeamState>): Promise<TeamState> {
  const userId = await requireUserId();
  try {
    if (!(await allowed("team", userId))) return no("That was a lot of changes at once. Wait a minute, then try again.");
    const reply = await run(userId);
    // The menu at the top of every page names the teams.
    if (reply.ok) revalidatePath("/dashboard", "layout");
    return reply;
  } catch (error) {
    unstable_rethrow(error);
    await reportError("Team", error);
    return no("TapTrail could not save this. Try again in a moment.");
  }
}

const readName = (value: unknown): { name: string } | { error: string } => {
  const name = teamName.safeParse(value);
  return name.success ? { name: name.data } : { error: `Give the team a name, up to ${TEAM_NAME_MAX} characters.` };
};

const openPlaces = (userId: string) => ({ userId, removedAt: null, team: { closedAt: null } });

export async function createTeam(_: TeamState, data: FormData): Promise<TeamState> {
  return asPerson(async (userId) => {
    const wish = readName(data.get("name"));
    if ("error" in wish) return no(wish);
    const requestKey = z.uuid().safeParse(data.get("requestKey"));
    if (!requestKey.success) return no("Reload the page, then try again.");
    if (await isPaused("teams")) return no(PAUSED.teams);
    return db().$transaction(async (tx) => {
      await tx.user.createMany({ data: { id: userId }, skipDuplicates: true });
      // Holds the person, so two forms at once cannot both take the last place.
      await tx.$queryRaw`SELECT 1 FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
      const made = await tx.team.findUnique({ where: { requestKey: requestKey.data }, select: { id: true, name: true, createdBy: true } });
      if (made) return made.createdBy === userId ? yes({ id: made.id, name: made.name }) : no("Reload the page, then try again.");
      if ((await tx.teamMember.count({ where: openPlaces(userId) })) >= TEAMS_MAX) return no(TOO_MANY);
      const id = `team_${randomUUID()}`;
      // Links belong to a row of User, so a team has one too.
      await tx.user.create({ data: { id } });
      await tx.team.create({ data: { id, name: wish.name, createdBy: userId, requestKey: requestKey.data, members: { create: { userId, role: "OWNER" } } } });
      await logTeam(tx, id, userId, "create", wish.name);
      return yes({ id, name: wish.name });
    });
  });
}

/** What owners may do. Asked inside the transaction that changes the team, and true until its end. */
const asOwner = (teamId: unknown, run: (tx: Parameters<typeof lockTeam>[0], team: { id: string; name: string }, userId: string) => Promise<TeamState>) =>
  asPerson(async (userId) => {
    if (!isTeamId(teamId)) return no(GONE);
    return db().$transaction(async (tx) => {
      const team = await lockTeam(tx, teamId);
      const me = team && (await memberOf(tx, teamId, userId));
      if (!me) return no(GONE);
      return me.role === "OWNER" ? run(tx, { id: teamId, name: team.name }, userId) : no(OWNERS);
    });
  });

export async function renameTeam(teamId: string, _: TeamState, data: FormData): Promise<TeamState> {
  const wish = readName(data.get("name"));
  if ("error" in wish) return no(wish);
  return asOwner(teamId, async (tx, team, userId) => {
    if (team.name !== wish.name) {
      await tx.team.update({ where: { id: team.id }, data: { name: wish.name } });
      await logTeam(tx, team.id, userId, "rename", `${team.name} to ${wish.name}`);
    }
    return yes({ name: wish.name });
  });
}

/** Makes a link that works once, for one address. TapTrail sends no email: the owner passes the link on. */
export async function inviteMember(teamId: string, _: TeamState, data: FormData): Promise<TeamState> {
  const email = z.string().trim().toLowerCase().max(254).pipe(z.email()).safeParse(data.get("email"));
  if (!email.success) return no({ error: "Enter the whole address of a Google account, such as maya@example.com." });
  const role = data.get("role");
  if (!isRole(role)) return no("Choose what the person may do.");
  const userId = await requireUserId();
  if (await isPaused("teams")) return no(PAUSED.teams);
  if (!(await allowed("inviteDay", userId).catch(() => false))) return no("That was a lot of invites for one day. Try again tomorrow.");
  return asOwner(teamId, async (tx, team) => {
    const now = new Date();
    const members = await tx.teamMember.findMany({ where: { teamId: team.id, removedAt: null }, select: { userId: true } });
    const known = await tx.authUser.findFirst({ where: { email: email.data, id: { in: members.map((member) => member.userId) } }, select: { id: true } });
    if (known) return no({ error: "This person is in the team already." });
    // A new link for the same address takes the place of the old one.
    await tx.teamInvite.updateMany({ where: { teamId: team.id, email: email.data, usedAt: null, revokedAt: null }, data: { revokedAt: now } });
    const open = await tx.teamInvite.count({ where: { teamId: team.id, usedAt: null, revokedAt: null, expiresAt: { gt: now } } });
    if (members.length + open >= MEMBERS_MAX) return no(FULL);
    const code = randomBytes(32).toString("base64url");
    await tx.teamInvite.create({
      data: { teamId: team.id, email: email.data, role, hash: hashOf(code), invitedBy: userId, expiresAt: new Date(now.getTime() + INVITE_DAYS * DAY_MS) },
    });
    await logTeam(tx, team.id, userId, "invite", `${email.data} as ${roles[role].name}`);
    return yes({ link: new URL(`/dashboard/teams/join/${code}`, siteUrl()).href, email: email.data });
  });
}

export async function withdrawInvite(teamId: string, inviteId: string): Promise<TeamState> {
  if (!z.uuid().safeParse(inviteId).success) return no("This invite is gone already.");
  return asOwner(teamId, async (tx, team, userId) => {
    const invite = await tx.teamInvite.findFirst({ where: { id: inviteId, teamId: team.id, usedAt: null, revokedAt: null }, select: { email: true } });
    if (!invite) return no("This invite is gone already.");
    await tx.teamInvite.update({ where: { id: inviteId }, data: { revokedAt: new Date() } });
    await logTeam(tx, team.id, userId, "uninvite", invite.email);
    return yes({ message: "Invite withdrawn. Its link no longer works." });
  });
}

const DEAD = "This invite was used, withdrawn or has run out. Ask an owner of the team for a new one.";

export async function acceptInvite(code: string): Promise<TeamState> {
  return asPerson(async (userId) => {
    if (typeof code !== "string" || code.length > 100) return no(DEAD);
    const hash = hashOf(code);
    const found = await db().teamInvite.findUnique({ where: { hash }, select: { teamId: true } });
    if (!found) return no(DEAD);
    return db().$transaction(async (tx) => {
      const { teamId } = found;
      const team = await lockTeam(tx, teamId);
      if (!team) return no(DEAD);
      const now = new Date();
      // Read again behind the lock: two tabs may both have found it open.
      const invite = await tx.teamInvite.findFirst({ where: { hash, usedAt: null, revokedAt: null, expiresAt: { gt: now } } });
      const person = await tx.authUser.findUnique({ where: { id: userId }, select: { email: true, emailVerified: true } });
      if (!invite || !person) return no(DEAD);
      if (!person.emailVerified || person.email.toLowerCase() !== invite.email) {
        return no("This invite is for another Google account. Sign out, then open the link again with the invited account.");
      }
      if (await memberOf(tx, teamId, userId)) return yes({ id: teamId, name: team.name });
      await tx.user.createMany({ data: { id: userId }, skipDuplicates: true });
      await tx.$queryRaw`SELECT 1 FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
      if ((await tx.teamMember.count({ where: openPlaces(userId) })) >= TEAMS_MAX) return no(TOO_MANY);
      if ((await tx.teamMember.count({ where: { teamId, removedAt: null } })) >= MEMBERS_MAX) return no("The team is full. Ask an owner to make room.");
      const place = { role: invite.role, joinedAt: now, removedAt: null };
      await tx.teamMember.upsert({ where: { teamId_userId: { teamId, userId } }, create: { teamId, userId, ...place }, update: place });
      await tx.teamInvite.update({ where: { id: invite.id }, data: { usedAt: now, usedBy: userId } });
      await logTeam(tx, teamId, userId, "join", `As ${roles[invite.role].name}`);
      return yes({ id: teamId, name: team.name });
    });
  });
}

export async function changeRole(teamId: string, memberId: string, role: string): Promise<TeamState> {
  if (!isRole(role) || !isPersonId(memberId)) return no("Reload the page, then try again.");
  return asOwner(teamId, async (tx, team, userId) => {
    const member = await memberOf(tx, team.id, memberId);
    if (!member) return no("This person left the team already.");
    if (member.role === role) return yes({ message: "Saved." });
    if (member.role === "OWNER") {
      if ((await ownersOf(tx, team.id)) === 1) return no(LAST_OWNER);
      await stopKeys(tx, team.id, memberId);
    }
    await tx.teamMember.update({ where: { teamId_userId: { teamId: team.id, userId: memberId } }, data: { role } });
    await logTeam(tx, team.id, userId, "role", about(memberId, `${roles[member.role].name} to ${roles[role].name}`));
    return yes({ message: `Saved. They are ${role === "VIEWER" ? "a viewer" : role === "EDITOR" ? "an editor" : "an owner"} now.` });
  });
}

export async function removeMember(teamId: string, memberId: string): Promise<TeamState> {
  if (!isPersonId(memberId)) return no("Reload the page, then try again.");
  return asOwner(teamId, async (tx, team, userId) => {
    if (memberId === userId) return no("To go yourself, use “Leave team”.");
    if (!(await memberOf(tx, team.id, memberId))) return no("This person left the team already.");
    await endPlace(tx, team.id, memberId);
    await logTeam(tx, team.id, userId, "remove", about(memberId));
    return yes({ message: "Removed. The links they made stay in the team." });
  });
}

export async function leaveTeam(teamId: string): Promise<TeamState> {
  return asPerson(async (userId) => {
    if (!isTeamId(teamId)) return no(GONE);
    return db().$transaction(async (tx) => {
      const team = await lockTeam(tx, teamId);
      const me = team && (await memberOf(tx, teamId, userId));
      if (!me) return no(GONE);
      if (me.role === "OWNER" && (await ownersOf(tx, teamId)) === 1) return no(LAST_OWNER);
      await endPlace(tx, teamId, userId);
      await logTeam(tx, teamId, userId, "leave");
      return yes({ message: `You left ${team.name}.` });
    });
  });
}

export async function closeTeam(teamId: string, typed: string): Promise<TeamState> {
  const reply = await asOwner(teamId, async (tx, team, userId) => {
    if (typeof typed !== "string" || typed.replace(/\s+/g, " ").trim().toLowerCase() !== team.name.toLowerCase()) return no("Type the name of the team to confirm.");
    await endTeam(tx, team.id, userId);
    return yes({ message: `${team.name} is closed. Its links no longer work.` });
  });
  if (!reply.ok) return reply;
  const cleared = await stopTeamLinks(teamId).catch(() => false);
  return cleared ? reply : { ...reply, message: `${reply.message} A few may go on for up to ten minutes.` };
}
