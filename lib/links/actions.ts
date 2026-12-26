"use server";

import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import { requireUserId } from "@/lib/auth";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { reportError } from "@/lib/errors";
import { Prisma } from "@/lib/generated/prisma/client";
import { isBlockedDestination } from "@/lib/links/blocked-domains";
import { clearCache, updateCache } from "@/lib/links/cache";
import { checkAlias, isReserved, randomCode } from "@/lib/links/code";
import { BULK_LIMIT, markDeleted } from "@/lib/links/delete";
import { checkDestination } from "@/lib/links/destination";
import { hostOf } from "@/lib/links/host";
import { findLookalike } from "@/lib/links/lookalike";
import { hasErrors, readOptions, type OptionErrors } from "@/lib/links/options";
import { ownHosts } from "@/lib/links/own-hosts";
import { getOwnLink, isLinkId } from "@/lib/links/queries";
import { hashPassword } from "@/lib/security/password";
import { allowed } from "@/lib/security/rate-limit";
import { findThreat } from "@/lib/security/safe-browsing";
import { threats, type Threat } from "@/lib/security/threats";
import { verifyTurnstile } from "@/lib/security/turnstile";

export type FormState = {
  ok?: boolean;
  message?: string;
  errors?: OptionErrors & { destination?: string; alias?: string };
  /** A host that looks like a well-known site. The owner has to confirm it. */
  confirmHost?: string;
  /** Google Safe Browsing lists the address. Its terms ask for a note next to the warning. */
  threat?: Threat;
  /** Changes on every reply, so the form can fetch a new Turnstile token. */
  at?: number;
};

const text = (data: FormData, name: string) => {
  const value = data.get(name);
  return typeof value === "string" ? value : "";
};

const TOO_FAST = "That was a lot of changes at once. Wait a minute, then try again.";
const OFFLINE = "TapTrail could not save this. Try again in a moment.";
const BLOCKED_USER = "TapTrail blocked your account, so you cannot make or change links.";
const DELETED_USER = "This account was deleted, so it cannot make or change links.";
const BLOCKED_LINK = "TapTrail disabled this link, so it cannot be changed.";
const BLOCKED_PLACE = "TapTrail does not allow links to this site.";
const SLOW_CACHE = "Saved. Visitors may still get the old result for up to ten minutes.";

function isDuplicate(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

type NewLink = Pick<
  Prisma.LinkUncheckedCreateInput,
  "ownerId" | "destination" | "host" | "tags" | "expiresAt" | "clickLimit" | "passwordHash" | "requestKey" | "reports"
>;

/** The link that an earlier submit of the same form already made. */
async function findSubmitted(ownerId: string, requestKey?: string | null) {
  if (!requestKey) return null;
  return db().link.findUnique({
    where: { ownerId_requestKey: { ownerId, requestKey } },
    select: { id: true, code: true, deletedAt: true },
  });
}

/** Returns null when the name is taken. */
async function insertLink(link: NewLink, alias: string | null) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = alias ?? randomCode();
    if (!alias && isReserved(code)) continue;
    try {
      return await db().link.create({
        data: { ...link, code, isCustom: alias !== null },
        select: { id: true, code: true },
      });
    } catch (error) {
      if (!isDuplicate(error)) throw error;
      // Either the same form arrived twice at once, or the name is taken.
      const submitted = await findSubmitted(link.ownerId, link.requestKey);
      if (submitted || alias) return submitted;
    }
  }
  throw new Error("No free random code after five tries");
}

/** The form's answer when Google lists the address, or null. */
async function checkThreat(url: string): Promise<Pick<FormState, "errors" | "threat"> | null> {
  const threat = await findThreat(url);
  return threat && { errors: { destination: `${threats[threat].warning} TapTrail does not allow it.` }, threat };
}

type Doubt = Pick<FormState, "errors" | "confirmHost"> | { report: string } | null;

/**
 * Stops addresses that imitate a well-known site. In doubtful cases the owner may
 * confirm the address, and the link then goes to the admins' report queue.
 */
function checkLookalike(host: string, data: FormData): Doubt {
  const found = findLookalike(host);
  if (!found) return null;
  if (found.certain) {
    return { errors: { destination: `This address imitates ${found.name}, so TapTrail does not allow it.` } };
  }
  if (text(data, "confirmHost") === host) return { report: `Automatic check: ${host} looks like ${found.name}.` };
  return {
    errors: { destination: `This is not the usual address of ${found.name}. Check it for typos, then confirm it below.` },
    confirmHost: host,
  };
}

export async function createLink(_: FormState, data: FormData): Promise<FormState> {
  const userId = await requireUserId();
  const fail = (state: FormState): FormState => ({ ...state, at: Date.now() });

  const destination = checkDestination(text(data, "destination"), ownHosts(env().NEXT_PUBLIC_APP_URL));
  const alias = text(data, "alias").trim() ? checkAlias(text(data, "alias")) : null;
  const { options, errors } = readOptions(data, new Date());
  let requestKey = isLinkId(text(data, "requestKey")) ? text(data, "requestKey") : null;
  if (!destination.ok || (alias && !alias.ok) || hasErrors(errors)) {
    return fail({
      errors: {
        ...errors,
        destination: destination.ok ? undefined : destination.error,
        alias: alias && !alias.ok ? alias.error : undefined,
      },
    });
  }

  const host = hostOf(destination.value);
  let link: Awaited<ReturnType<typeof insertLink>>;
  try {
    const submitted = await findSubmitted(userId, requestKey);
    if (submitted && !submitted.deletedAt) redirect(`/dashboard/links/${submitted.id}`);
    // Its link was deleted since, so sending the form again asks for a new one.
    if (submitted) requestKey = null;

    const [minute, day] = await Promise.all([
      allowed("createMinute", userId),
      allowed("createDay", userId),
    ]);
    if (!minute) return fail({ message: TOO_FAST });
    if (!day) return fail({ message: "You reached today’s limit of 200 new links." });

    const [known, blockedPlace] = await Promise.all([
      db().user.findUnique({ where: { id: userId }, select: { blockedAt: true, deletedAt: true } }),
      isBlockedDestination(destination.value),
    ]);
    if (known?.blockedAt) return fail({ message: BLOCKED_USER });
    if (known?.deletedAt) return fail({ message: DELETED_USER });
    if (blockedPlace) return fail({ errors: { destination: BLOCKED_PLACE } });
    const doubt = checkLookalike(host, data);
    if (doubt && !("report" in doubt)) return fail(doubt);
    const listed = await checkThreat(destination.value);
    if (listed) return fail(listed);

    // Ad blockers and some networks stop the browser check. Those people can
    // still create links, only fewer of them.
    if (!(await verifyTurnstile(text(data, "cf-turnstile-response"), "create-link"))) {
      const [uncheckedMinute, uncheckedDay] = await Promise.all([
        allowed("uncheckedMinute", userId),
        allowed("uncheckedDay", userId),
      ]);
      if (!uncheckedMinute) return fail({ message: TOO_FAST });
      if (!uncheckedDay) {
        return fail({
          message:
            "You reached today’s limit of 30 new links without the browser check. To add more, allow challenges.cloudflare.com in your ad blocker.",
        });
      }
    }

    const lastActiveAt = new Date();
    await db().user.upsert({
      where: { id: userId },
      create: { id: userId, lastActiveAt },
      update: { lastActiveAt },
    });
    const { password, ...rest } = options;
    link = await insertLink(
      {
        ...rest,
        ownerId: userId,
        destination: destination.value,
        host,
        requestKey,
        passwordHash: password ? await hashPassword(password) : null,
        reports: doubt
          ? { create: { reason: "PHISHING", details: doubt.report, destination: destination.value } }
          : undefined,
      },
      alias?.value ?? null,
    );
  } catch (error) {
    unstable_rethrow(error);
    await reportError("Create link", error);
    return fail({ message: OFFLINE });
  }
  if (!link) return fail({ errors: { alias: "This name is taken. Choose another." } });

  // An earlier visit to this code may have cached "no such link".
  await clearCache(link.code);
  revalidatePath("/dashboard", "layout");
  redirect(`/dashboard/links/${link.id}`);
}

type OwnLink = NonNullable<Awaited<ReturnType<typeof getOwnLink>>>;
type Change =
  | { data: Prisma.LinkUpdateManyMutationInput; report?: Prisma.ReportUncheckedCreateInput }
  | Pick<FormState, "errors" | "confirmHost" | "threat">;

async function change(
  id: string,
  prepare: (link: OwnLink) => Change | Promise<Change>,
  done: string,
): Promise<FormState> {
  const userId = await requireUserId();
  try {
    if (!(await allowed("change", userId))) return { message: TOO_FAST, at: Date.now() };
    const link = await getOwnLink(userId, id);
    if (!link) return { message: "This link no longer exists.", at: Date.now() };
    if (link.owner.blockedAt) return { message: BLOCKED_USER, at: Date.now() };
    if (link.owner.deletedAt) return { message: DELETED_USER, at: Date.now() };
    if (link.blockedAt) return { message: BLOCKED_LINK, at: Date.now() };

    const next = await prepare(link);
    if (!("data" in next)) return { ...next, at: Date.now() };
    await db().$transaction(async (tx) => {
      const { count } = await tx.link.updateMany({
        where: { id: link.id, ownerId: userId, blockedAt: null, deletedAt: null },
        data: next.data,
      });
      if (next.report && count > 0) await tx.report.create({ data: next.report });
    });
    const cleared = await clearCache(link.code);
    revalidatePath("/dashboard", "layout");
    return { ok: true, message: cleared ? done : SLOW_CACHE, at: Date.now() };
  } catch (error) {
    await reportError("Change link", error);
    return { message: OFFLINE, at: Date.now() };
  }
}

export async function updateLink(id: string, _: FormState, data: FormData): Promise<FormState> {
  return change(
    String(id),
    async (link) => {
      const destination = checkDestination(text(data, "destination"), ownHosts(env().NEXT_PUBLIC_APP_URL));
      const { options, errors } = readOptions(data, new Date(), link);
      if (!destination.ok || hasErrors(errors)) {
        return {
          errors: { ...errors, destination: destination.ok ? undefined : destination.error },
        };
      }
      if (await isBlockedDestination(destination.value)) {
        return { errors: { destination: BLOCKED_PLACE } };
      }
      const host = hostOf(destination.value);
      // Confirmed before, or older than this check: other settings can still be saved.
      const doubt = host === hostOf(link.destination) ? null : checkLookalike(host, data);
      if (doubt && !("report" in doubt)) return doubt;
      // Only a new address, so other settings can be saved whatever Google says today.
      const listed = destination.value === link.destination ? null : await checkThreat(destination.value);
      if (listed) return listed;
      const { password, ...rest } = options;
      return {
        data: {
          ...rest,
          destination: destination.value,
          host,
          // Left out when undefined, which keeps the current password.
          passwordHash: password ? await hashPassword(password) : password,
        },
        report: doubt
          ? { linkId: link.id, reason: "PHISHING", details: doubt.report, destination: destination.value }
          : undefined,
      };
    },
    "Changes saved.",
  );
}

export async function setLinkActive(id: string, active: boolean): Promise<FormState> {
  return change(
    String(id),
    () => ({ data: { disabledAt: active === true ? null : new Date() } }),
    active === true ? "Link is on." : "Link is off.",
  );
}

/** Ids from the browser, each once, or null when the list makes no sense. */
function readIds(ids: unknown): string[] | null {
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > BULK_LIMIT) return null;
  return ids.every((id) => typeof id === "string" && isLinkId(id)) ? [...new Set(ids as string[])] : null;
}

const links = (count: number) => (count === 1 ? "1 link" : `${count} links`);

/** Several links count as one change. `run` returns the names it closed. */
async function closeLinks(
  ids: unknown,
  run: (userId: string, wanted: string[]) => Promise<string[] | FormState>,
  done: (closed: number, wanted: number) => string,
): Promise<FormState> {
  const userId = await requireUserId();
  const wanted = readIds(ids);
  if (!wanted) return { message: `Choose between 1 and ${BULK_LIMIT} links.`, at: Date.now() };
  try {
    if (!(await allowed("change", userId))) return { message: TOO_FAST, at: Date.now() };
    const codes = await run(userId, wanted);
    if (!Array.isArray(codes)) return { ...codes, at: Date.now() };
    const closed = await updateCache(codes, true);
    revalidatePath("/dashboard", "layout");
    return { ok: true, message: closed ? done(codes.length, wanted.length) : SLOW_CACHE, at: Date.now() };
  } catch (error) {
    await reportError("Close links", error);
    return { message: OFFLINE, at: Date.now() };
  }
}

/** Blocked links and accounts may be deleted too: that opens nothing, and admins still see them. */
export async function deleteLinks(ids: string[]): Promise<FormState> {
  return closeLinks(
    ids,
    (userId, wanted) => markDeleted(db(), wanted, userId, userId),
    // One that is already gone was deleted in another tab, which is what they wanted.
    (_, wanted) => (wanted === 1 ? "Link deleted." : `${links(wanted)} deleted.`),
  );
}

/** For the page of the link itself, which is gone afterwards. */
export async function deleteAndLeave(id: string): Promise<FormState> {
  const reply = await deleteLinks([id]);
  if (reply.ok && reply.message !== SLOW_CACHE) redirect("/dashboard/links");
  return reply;
}

export async function turnOffLinks(ids: string[]): Promise<FormState> {
  return closeLinks(
    ids,
    async (userId, wanted) => {
      const owner = await db().user.findUnique({ where: { id: userId }, select: { blockedAt: true } });
      if (owner?.blockedAt) return { message: BLOCKED_USER };
      const rows = await db().link.updateManyAndReturn({
        where: { id: { in: wanted }, ownerId: userId, deletedAt: null, blockedAt: null, disabledAt: null },
        data: { disabledAt: new Date() },
        select: { code: true },
      });
      return rows.map((row) => row.code);
    },
    (closed, wanted) => {
      if (closed === 0) return "These links were already off.";
      const rest = wanted - closed;
      return `${links(closed)} turned off.${rest > 0 ? ` ${links(rest)} did not work before either.` : ""}`;
    },
  );
}
