import "server-only";
import { db } from "@/lib/db";
import { reportError } from "@/lib/errors";
import type { Prisma } from "@/lib/generated/prisma/client";
import type { FormState } from "@/lib/links/actions";
import { updateCache } from "@/lib/links/cache";
import { isBlockedDestination } from "@/lib/links/blocked-domains";
import { BLOCKED_PLACE, checkLookalike, checkThreat } from "@/lib/links/checks";
import { BLOCKED_TEAM, BLOCKED_USER, DELETED_USER, OFFLINE, TOO_FAST } from "@/lib/links/create";
import { hostOf } from "@/lib/links/host";
import type { getOwnLink } from "@/lib/links/queries";
import { allowed } from "@/lib/security/rate-limit";
import { Denied, hold, personal, type Space } from "@/lib/teams/space";

const BLOCKED_LINK = "TapTrail disabled this link, so it cannot be changed.";
export const SLOW_CACHE = "Saved. Visitors may still get the old result for up to ten minutes.";

export type OwnLink = NonNullable<Awaited<ReturnType<typeof getOwnLink>>>;
export type Change =
  | { data: Prisma.LinkUncheckedUpdateManyInput; report?: Prisma.ReportUncheckedCreateInput }
  | Pick<FormState, "errors" | "confirmHost" | "threat">;

/** Every check for the address of a link that exists already. `destination` went through readDestination(). */
export async function checkMove(link: OwnLink, destination: string, confirmHost: string | null) {
  if (await isBlockedDestination(destination)) return { errors: { destination: BLOCKED_PLACE } };
  const host = hostOf(destination);
  // Confirmed before, or older than this check: other settings can still be saved.
  const doubt = host === hostOf(link.destination) ? null : checkLookalike(host, confirmHost);
  if (doubt && !("report" in doubt)) return doubt;
  // Only a new address, so other settings can be saved whatever Google says today.
  const listed = destination === link.destination ? null : await checkThreat(destination);
  if (listed) return listed;
  return {
    data: { destination, host },
    report: doubt ? { linkId: link.id, reason: "PHISHING" as const, details: doubt.report, destination } : undefined,
  };
}

/**
 * Changes one link, for the website, the API and AI assistants. `find` must only
 * ever return a link of `space`, which is the person's own unless they work in a team.
 */
export async function changeLink(
  userId: string,
  find: () => Promise<OwnLink | null>,
  prepare: (link: OwnLink) => Change | Promise<Change>,
  done: string,
  space: Space = personal(userId),
): Promise<FormState> {
  try {
    if (!(await allowed("change", userId))) return { message: TOO_FAST, at: Date.now() };
    const link = await find();
    if (!link) return { message: "This link no longer exists.", at: Date.now() };
    if (link.owner.blockedAt) return { message: space.team ? BLOCKED_TEAM : BLOCKED_USER, at: Date.now() };
    if (link.owner.deletedAt) return { message: DELETED_USER, at: Date.now() };
    if (link.blockedAt) return { message: BLOCKED_LINK, at: Date.now() };

    const next = await prepare(link);
    if (!("data" in next)) return { ...next, at: Date.now() };
    await db().$transaction(async (tx) => {
      await hold(tx, space);
      const { count } = await tx.link.updateMany({
        where: { id: link.id, ownerId: space.id, blockedAt: null, deletedAt: null },
        data: next.data,
      });
      if (next.report && count > 0) await tx.report.create({ data: next.report });
    });
    const cleared = await updateCache([link.code], false);
    return { ok: true, message: cleared ? done : SLOW_CACHE, at: Date.now() };
  } catch (error) {
    if (error instanceof Denied) return { message: error.message, at: Date.now() };
    await reportError("Change link", error);
    return { message: OFFLINE, at: Date.now() };
  }
}
