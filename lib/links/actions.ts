"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUserId } from "@/lib/auth";
import { ownCampaign } from "@/lib/campaigns/queries";
import { db } from "@/lib/db";
import { reportError } from "@/lib/errors";
import type { Prisma } from "@/lib/generated/prisma/client";
import { updateCache } from "@/lib/links/cache";
import { changeLink, checkMove, SLOW_CACHE, type Change, type OwnLink } from "@/lib/links/change";
import { readDestination } from "@/lib/links/checks";
import { BLOCKED_TEAM, BLOCKED_USER, checkBrowser, OFFLINE, text, TOO_FAST } from "@/lib/links/create";
import { markDeleted, markOff } from "@/lib/links/delete";
import { BULK_LIMIT, deletePhrase, isDeletePhrase, PAGE_SIZE, readView, type ListView } from "@/lib/links/list";
import { makeLink } from "@/lib/links/make";
import { hasErrors, readOptions, type OptionErrors } from "@/lib/links/options";
import { getOwnLink, isLinkId, matchingCodes, matchingIds } from "@/lib/links/queries";
import { shortUrl } from "@/lib/links/short-url";
import { hashPassword } from "@/lib/security/password";
import { allowed } from "@/lib/security/rate-limit";
import type { Threat } from "@/lib/security/threats";
import { actingSpace, Denied, hold, personal, type Space } from "@/lib/teams/space";

export type FormState = {
  ok?: boolean;
  message?: string;
  errors?: OptionErrors & { destination?: string; alias?: string; campaign?: string };
  /** A host that looks like a well-known site. The owner has to confirm it. */
  confirmHost?: string;
  /** Google Safe Browsing lists the address. Its terms ask for a note next to the warning. */
  threat?: Threat;
  /** Changes on every reply, so the form can fetch a new Turnstile token. */
  at?: number;
};

/** A link that somebody just made, for a form that stays on its page. */
export type MadeLink = FormState & { id?: string; /** Its short address. */ short?: string };

const now = <Reply extends FormState>(reply: Reply) => ({ ...reply, at: Date.now() });

async function fromForm(space: Space, data: FormData): Promise<MadeLink> {
  const made = await makeLink(
    space,
    {
      destination: text(data, "destination"),
      alias: text(data, "alias"),
      options: data,
      confirmHost: text(data, "confirmHost"),
      requestKey: isLinkId(text(data, "requestKey")) ? text(data, "requestKey") : null,
      campaignId: text(data, "campaignId") || null,
    },
    { limits: ["createMinute", "createDay"], last: () => checkBrowser(space.userId, data) },
  );
  if ("refused" in made) return now(made.refused);
  revalidatePath("/dashboard", "layout");
  return now({ ok: true, id: made.id, short: shortUrl(made.code) });
}

/** Opens the page of the new link. */
export async function createLink(_: FormState, data: FormData): Promise<FormState> {
  const space = await actingSpace("edit", data.get("space"));
  if ("refused" in space) return now({ message: space.refused });
  const made = await fromForm(space, data);
  if (made.id) redirect(`/dashboard/links/${made.id}`);
  return made;
}

/** The same for the bio page, which stays open. That page is personal, and so is its link. */
export async function createLinkHere(_: FormState, data: FormData): Promise<MadeLink> {
  return fromForm(personal(await requireUserId()), data);
}

async function change(
  id: string,
  prepare: (link: OwnLink) => Change | Promise<Change>,
  done: string,
): Promise<FormState> {
  const space = await actingSpace();
  if ("refused" in space) return now({ message: space.refused });
  const reply = await changeLink(space.userId, () => getOwnLink(space.id, id), prepare, done, space);
  if (reply.ok) revalidatePath("/dashboard", "layout");
  return reply;
}

export async function updateLink(id: string, _: FormState, data: FormData): Promise<FormState> {
  return change(
    String(id),
    async (link) => {
      const { options, errors } = readOptions(data, new Date(), link);
      // Left out when the form did not show it, which keeps the campaign.
      const wanted = text(data, "campaignId");
      if (wanted && wanted !== link.campaignId && !(await ownCampaign(link.ownerId, wanted))) {
        return { errors: { campaign: "This campaign no longer exists. Choose another one." } };
      }
      const campaignId = data.has("campaignId") ? wanted || null : undefined;
      // An image link keeps its page. TapTrail wrote that address itself, and nobody else may.
      if (link.image) {
        if (hasErrors(errors)) return { errors };
        const { password, ...rest } = options;
        return { data: { ...rest, campaignId, passwordHash: password ? await hashPassword(password) : password } };
      }
      const destination = readDestination(text(data, "destination"));
      if (!destination.ok || hasErrors(errors)) {
        return {
          errors: { ...errors, destination: destination.ok ? undefined : destination.error },
        };
      }
      const place = await checkMove(link, destination.value, text(data, "confirmHost"));
      if (!("data" in place)) return place;
      const { password, ...rest } = options;
      return {
        // Left out when undefined, which keeps the current password.
        data: { ...rest, campaignId, ...place.data, passwordHash: password ? await hashPassword(password) : password },
        report: place.report,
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

/**
 * Several links count as one change. `run` returns the names it changed. For "all
 * matching", the server looks for the links itself, and `count` is the number the
 * person saw: with any other number nothing happens.
 */
async function bulk(
  chosen: Chosen,
  count: number | undefined,
  run: (tx: Prisma.TransactionClient, space: Space, wanted: string[]) => Promise<string[] | FormState>,
  done: (closed: number, wanted: number) => string,
  closes = true,
): Promise<FormState> {
  const space = await actingSpace();
  if ("refused" in space) return now({ message: space.refused });
  try {
    if (!(await allowed("change", space.userId))) return now({ message: TOO_FAST });
    let wanted: string[] | null = null;
    if (Array.isArray(chosen)) wanted = readIds(chosen);
    else if (chosen && typeof chosen === "object") {
      wanted = await matchingIds(space.id, readView(chosen));
      if (wanted.length !== count) {
        revalidatePath("/dashboard", "layout");
        return now({ message: `Your list changed: it has ${links(wanted.length)} now. Nothing was done. Look at it, then try again.` });
      }
    }
    if (!wanted || wanted.length === 0) return now({ message: `Choose between 1 and ${BULK_LIMIT} links.` });
    const ids = wanted;
    const codes = await db().$transaction(async (tx) => {
      await hold(tx, space);
      return run(tx, space, ids);
    });
    if (!Array.isArray(codes)) return now(codes);
    const closed = !closes || (await updateCache(codes, true));
    revalidatePath("/dashboard", "layout");
    return now({ ok: true, message: closed ? done(codes.length, wanted.length) : SLOW_CACHE });
  } catch (error) {
    if (error instanceof Denied) return now({ message: error.message });
    await reportError("Change links", error);
    return now({ message: OFFLINE });
  }
}

/**
 * Blocked links and accounts may be deleted too: that opens nothing, and admins still see them.
 * More links than one page shows need the typed words, checked here and not only in the browser.
 */
export async function deleteLinks(chosen: Chosen, count?: number, typed?: string): Promise<FormState> {
  return bulk(
    chosen,
    count,
    async (tx, space, wanted) =>
      wanted.length > PAGE_SIZE && !isDeletePhrase(typed, wanted.length)
        ? { message: `To delete ${links(wanted.length)}, type “${deletePhrase(wanted.length)}”.` }
        : markDeleted(tx, wanted, space.userId, space.id),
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
  return bulk(
    chosen,
    count,
    async (tx, space, wanted) => {
      const owner = await tx.user.findUnique({ where: { id: space.id }, select: { blockedAt: true } });
      return owner?.blockedAt ? { message: space.team ? BLOCKED_TEAM : BLOCKED_USER } : markOff(tx, wanted, space.id);
    },
    (closed, wanted) => {
      if (closed === 0) return "These links were already off.";
      const rest = wanted - closed;
      return `${links(closed)} turned off.${rest > 0 ? ` ${links(rest)} did not work before either.` : ""}`;
    },
  );
}

/** Puts links in a campaign, or in none with an empty id. Their clicks go with them. */
export async function moveLinks(chosen: Chosen, count: number | undefined, campaignId: string): Promise<FormState> {
  const id = typeof campaignId === "string" ? campaignId : "";
  let name = "";
  return bulk(
    chosen,
    count,
    async (tx, space, wanted) => {
      if (id) {
        const campaign = await ownCampaign(space.id, id);
        if (!campaign) return { message: "This campaign no longer exists. Choose another one." };
        name = campaign.name;
      }
      const { count } = await tx.link.updateMany({
        where: { id: { in: wanted }, ownerId: space.id, deletedAt: null },
        data: { campaignId: id || null },
      });
      return wanted.slice(0, count);
    },
    (moved) => (id ? `${links(moved)} in “${name}” now.` : `${links(moved)} in no campaign now.`),
    false,
  );
}

/** Names and addresses of all matching links, for a file with their QR codes. */
export async function linksForCodes(view: ListView): Promise<FormState & { links?: { code: string; url: string }[] }> {
  const space = await actingSpace("view");
  if ("refused" in space) return now({ message: space.refused });
  try {
    if (!(await allowed("change", space.userId))) return now({ message: TOO_FAST });
    const codes = await matchingCodes(space.id, readView({ ...view }), BULK_LIMIT);
    return now({ ok: true, links: codes.map((code) => ({ code, url: shortUrl(code) })) });
  } catch (error) {
    await reportError("Links for codes", error);
    return now({ message: OFFLINE });
  }
}
