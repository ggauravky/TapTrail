import "server-only";
import type { FormState } from "@/lib/links/actions";
import { db } from "@/lib/db";
import { Prisma } from "@/lib/generated/prisma/client";
import { isReserved, randomCode } from "@/lib/links/code";
import { note } from "@/lib/security/events";
import { isPaused, PAUSED } from "@/lib/security/pauses";
import { allowed, takeAll } from "@/lib/security/rate-limit";
import { verifyTurnstile } from "@/lib/security/turnstile";
import { hold, type Space } from "@/lib/teams/space";

/** What all ways to make a link share, see lib/links/make.ts. */

export const text = (data: FormData, name: string) => {
  const value = data.get(name);
  return typeof value === "string" ? value : "";
};

export const TOO_FAST = "That was a lot of changes at once. Wait a minute, then try again.";
export const OFFLINE = "TapTrail could not save this. Try again in a moment.";
export const BLOCKED_USER = "TapTrail blocked your account, so you cannot make or change links.";
export const BLOCKED_TEAM = "TapTrail blocked this team, so nobody can make or change its links.";
export const DELETED_USER = "This account was deleted, so it cannot make or change links.";
export const TAKEN = "This name is taken. Choose another.";

function isDuplicate(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

type NewLink = Pick<
  Prisma.LinkUncheckedCreateInput,
  | "ownerId"
  | "destination"
  | "host"
  | "tags"
  | "expiresAt"
  | "clickLimit"
  | "passwordHash"
  | "requestKey"
  | "reports"
  | "image"
  | "campaignId"
  | "madeBy"
>;

/** The link that an earlier submit of the same form already made. */
export async function findSubmitted(ownerId: string, requestKey?: string | null) {
  if (!requestKey) return null;
  return db().link.findUnique({
    where: { ownerId_requestKey: { ownerId, requestKey } },
    select: { id: true, code: true, deletedAt: true },
  });
}

/**
 * Returns null when the name is taken. "earlier" marks a link that the same request had already made.
 * With a `space`, a team member's right to do this is checked once more with the write itself.
 */
export async function insertLink(link: NewLink, alias: string | null, space?: Space) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = alias ?? randomCode();
    if (!alias && isReserved(code)) continue;
    try {
      const data = { ...link, code, isCustom: alias !== null };
      const select = { id: true, code: true };
      const made = space?.team
        ? await db().$transaction(async (tx) => {
            await hold(tx, space);
            return tx.link.create({ data: { ...data, madeBy: space.userId }, select });
          })
        : await db().link.create({ data, select });
      return { ...made, earlier: false };
    } catch (error) {
      if (!isDuplicate(error)) throw error;
      // Either the same form arrived twice at once, or the name is taken.
      const submitted = await findSubmitted(link.ownerId, link.requestKey);
      if (submitted) return { id: submitted.id, code: submitted.code, earlier: true };
      if (alias) return null;
    }
  }
  throw new Error("No free random code after five tries");
}

export const speedMessages = {
  createMinute: TOO_FAST,
  createDay: "You reached today’s limit of 200 new links.",
};

export async function checkSpeed(userId: string): Promise<FormState | null> {
  const refused = await takeAll(["createMinute", "createDay"], userId);
  return refused && { message: speedMessages[refused] };
}

/** The person is asked about with every request already, so this is about whoever owns the links. */
export async function checkAccount(space: Space): Promise<FormState | null> {
  const [known, paused] = await Promise.all([
    db().user.findUnique({ where: { id: space.id }, select: { blockedAt: true, deletedAt: true } }),
    isPaused("newLinks"),
  ]);
  if (known?.blockedAt) return { message: space.team ? BLOCKED_TEAM : BLOCKED_USER };
  if (known?.deletedAt) return { message: DELETED_USER };
  return paused ? { message: PAUSED.newLinks } : null;
}

/**
 * Ad blockers and some networks stop the browser check. Those people can still
 * create links, only fewer of them.
 */
export async function checkBrowser(userId: string, data: FormData): Promise<FormState | null> {
  if (await verifyTurnstile(text(data, "cf-turnstile-response"), "create-link")) return null;
  note("browserCheck", userId);
  const [minute, day] = await Promise.all([allowed("uncheckedMinute", userId), allowed("uncheckedDay", userId)]);
  if (!minute) return { message: TOO_FAST };
  return day
    ? null
    : {
        message:
          "You reached today’s limit of 30 new links without the browser check. To add more, allow challenges.cloudflare.com in your ad blocker.",
      };
}

export async function touchUser(id: string): Promise<void> {
  const lastActiveAt = new Date();
  await db().user.upsert({ where: { id }, create: { id, lastActiveAt }, update: { lastActiveAt } });
}
