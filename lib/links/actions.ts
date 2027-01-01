"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUserId } from "@/lib/auth";
import { db } from "@/lib/db";
import { reportError } from "@/lib/errors";
import { isBlockedDestination } from "@/lib/links/blocked-domains";
import { updateCache } from "@/lib/links/cache";
import { changeLink, SLOW_CACHE, type Change, type OwnLink } from "@/lib/links/change";
import { BLOCKED_PLACE, checkLookalike, checkPlace, checkThreat, readDestination } from "@/lib/links/checks";
import { checkAlias } from "@/lib/links/code";
import {
  BLOCKED_USER,
  checkAccount,
  checkBrowser,
  checkSpeed,
  findSubmitted,
  insertLink,
  OFFLINE,
  TAKEN,
  text,
  TOO_FAST,
  touchUser,
} from "@/lib/links/create";
import { markDeleted, markOff } from "@/lib/links/delete";
import { hostOf } from "@/lib/links/host";
import { BULK_LIMIT, deletePhrase, isDeletePhrase, PAGE_SIZE, readView, type ListView } from "@/lib/links/list";
import { hasErrors, readOptions, type OptionErrors } from "@/lib/links/options";
import { getOwnLink, isLinkId, matchingCodes, matchingIds } from "@/lib/links/queries";
import { shortUrl } from "@/lib/links/short-url";
import { hashPassword } from "@/lib/security/password";
import { allowed } from "@/lib/security/rate-limit";
import type { Threat } from "@/lib/security/threats";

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

/** A link that somebody just made, for a form that stays on its page. */
export type MadeLink = FormState & { id?: string };

async function makeLink(userId: string, data: FormData): Promise<MadeLink> {
  const fail = (state: FormState): FormState => ({ ...state, at: Date.now() });

  const destination = readDestination(text(data, "destination"));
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
    if (submitted && !submitted.deletedAt) return { ok: true, id: submitted.id };
    // Its link was deleted since, so sending the form again asks for a new one.
    if (submitted) requestKey = null;

    const tooFast = await checkSpeed(userId);
    if (tooFast) return fail(tooFast);

    const [refused, doubt] = await Promise.all([
      checkAccount(userId),
      checkPlace(destination.value, text(data, "confirmHost")),
    ]);
    if (refused) return fail(refused);
    if (doubt && !("report" in doubt)) return fail(doubt);

    const unchecked = await checkBrowser(userId, data);
    if (unchecked) return fail(unchecked);

    await touchUser(userId);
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
    await reportError("Create link", error);
    return fail({ message: OFFLINE });
  }
  if (!link) return fail({ errors: { alias: TAKEN } });

  // An earlier visit to this code may have cached "no such link".
  await updateCache([link.code], false);
  revalidatePath("/dashboard", "layout");
  return { ok: true, id: link.id };
}

/** Opens the page of the new link. */
export async function createLink(_: FormState, data: FormData): Promise<FormState> {
  const made = await makeLink(await requireUserId(), data);
  if (made.id) redirect(`/dashboard/links/${made.id}`);
  return made;
}

/** The same, but the page that asked stays open. */
export async function createLinkHere(_: FormState, data: FormData): Promise<MadeLink> {
  return { ...(await makeLink(await requireUserId(), data)), at: Date.now() };
}

async function change(
  id: string,
  prepare: (link: OwnLink) => Change | Promise<Change>,
  done: string,
): Promise<FormState> {
  const userId = await requireUserId();
  const reply = await changeLink(userId, () => getOwnLink(userId, id), prepare, done);
  if (reply.ok) revalidatePath("/dashboard", "layout");
  return reply;
}

export async function updateLink(id: string, _: FormState, data: FormData): Promise<FormState> {
  return change(
    String(id),
    async (link) => {
      const { options, errors } = readOptions(data, new Date(), link);
      // An image link keeps its page. TapTrail wrote that address itself, and nobody else may.
      if (link.image) {
        if (hasErrors(errors)) return { errors };
        const { password, ...rest } = options;
        return { data: { ...rest, passwordHash: password ? await hashPassword(password) : password } };
      }
      const destination = readDestination(text(data, "destination"));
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
      const doubt = host === hostOf(link.destination) ? null : checkLookalike(host, text(data, "confirmHost"));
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

/** Single links by id, or every link that a view of the list shows, on all its pages. */
export type Chosen = string[] | ListView;

/** Ids from the browser, each once, or null when the list makes no sense. */
function readIds(ids: unknown[]): string[] | null {
  if (ids.length === 0 || ids.length > BULK_LIMIT) return null;
  return ids.every((id) => typeof id === "string" && isLinkId(id)) ? [...new Set(ids as string[])] : null;
}

const links = (count: number) => `${count.toLocaleString("en")} ${count === 1 ? "link" : "links"}`;
const now = <Reply extends FormState>(reply: Reply) => ({ ...reply, at: Date.now() });

/**
 * Several links count as one change. `run` returns the names it closed. For "all
 * matching", the server looks for the links itself, and `count` is the number the
 * person saw: with any other number nothing happens.
 */
async function closeLinks(
  chosen: Chosen,
  count: number | undefined,
  run: (userId: string, wanted: string[]) => Promise<string[] | FormState>,
  done: (closed: number, wanted: number) => string,
): Promise<FormState> {
  const userId = await requireUserId();
  try {
    if (!(await allowed("change", userId))) return now({ message: TOO_FAST });
    let wanted: string[] | null = null;
    if (Array.isArray(chosen)) wanted = readIds(chosen);
    else if (chosen && typeof chosen === "object") {
      wanted = await matchingIds(userId, readView(chosen));
      if (wanted.length !== count) {
        revalidatePath("/dashboard", "layout");
        return now({ message: `Your list changed: it has ${links(wanted.length)} now. Nothing was done. Look at it, then try again.` });
      }
    }
    if (!wanted || wanted.length === 0) return now({ message: `Choose between 1 and ${BULK_LIMIT} links.` });
    const codes = await run(userId, wanted);
    if (!Array.isArray(codes)) return now(codes);
    const closed = await updateCache(codes, true);
    revalidatePath("/dashboard", "layout");
    return now({ ok: true, message: closed ? done(codes.length, wanted.length) : SLOW_CACHE });
  } catch (error) {
    await reportError("Close links", error);
    return now({ message: OFFLINE });
  }
}

/**
 * Blocked links and accounts may be deleted too: that opens nothing, and admins still see them.
 * More links than one page shows need the typed words, checked here and not only in the browser.
 */
export async function deleteLinks(chosen: Chosen, count?: number, typed?: string): Promise<FormState> {
  return closeLinks(
    chosen,
    count,
    async (userId, wanted) =>
      wanted.length > PAGE_SIZE && !isDeletePhrase(typed, wanted.length)
        ? { message: `To delete ${links(wanted.length)}, type “${deletePhrase(wanted.length)}”.` }
        : markDeleted(db(), wanted, userId, userId),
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

export async function turnOffLinks(chosen: Chosen, count?: number): Promise<FormState> {
  return closeLinks(
    chosen,
    count,
    async (userId, wanted) => {
      const owner = await db().user.findUnique({ where: { id: userId }, select: { blockedAt: true } });
      return owner?.blockedAt ? { message: BLOCKED_USER } : markOff(db(), wanted, userId);
    },
    (closed, wanted) => {
      if (closed === 0) return "These links were already off.";
      const rest = wanted - closed;
      return `${links(closed)} turned off.${rest > 0 ? ` ${links(rest)} did not work before either.` : ""}`;
    },
  );
}

/** Names and addresses of all matching links, for a file with their QR codes. */
export async function linksForCodes(view: ListView): Promise<FormState & { links?: { code: string; url: string }[] }> {
  const userId = await requireUserId();
  try {
    if (!(await allowed("change", userId))) return now({ message: TOO_FAST });
    const codes = await matchingCodes(userId, readView({ ...view }), BULK_LIMIT);
    return now({ ok: true, links: codes.map((code) => ({ code, url: shortUrl(code) })) });
  } catch (error) {
    await reportError("Links for codes", error);
    return now({ message: OFFLINE });
  }
}
