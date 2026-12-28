import "server-only";
import { db } from "@/lib/db";
import { reportError } from "@/lib/errors";
import type { Prisma } from "@/lib/generated/prisma/client";
import type { FormState } from "@/lib/links/actions";
import { updateCache } from "@/lib/links/cache";
import { BLOCKED_USER, DELETED_USER, OFFLINE, TOO_FAST } from "@/lib/links/create";
import type { getOwnLink } from "@/lib/links/queries";
import { allowed } from "@/lib/security/rate-limit";

const BLOCKED_LINK = "TapTrail disabled this link, so it cannot be changed.";
export const SLOW_CACHE = "Saved. Visitors may still get the old result for up to ten minutes.";

export type OwnLink = NonNullable<Awaited<ReturnType<typeof getOwnLink>>>;
export type Change =
  | { data: Prisma.LinkUpdateManyMutationInput; report?: Prisma.ReportUncheckedCreateInput }
  | Pick<FormState, "errors" | "confirmHost" | "threat">;

/**
 * Changes one link of `userId`, for the website and for AI assistants. `find`
 * must only ever return a link of that user.
 */
export async function changeLink(
  userId: string,
  find: () => Promise<OwnLink | null>,
  prepare: (link: OwnLink) => Change | Promise<Change>,
  done: string,
): Promise<FormState> {
  try {
    if (!(await allowed("change", userId))) return { message: TOO_FAST, at: Date.now() };
    const link = await find();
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
    const cleared = await updateCache([link.code], false);
    return { ok: true, message: cleared ? done : SLOW_CACHE, at: Date.now() };
  } catch (error) {
    await reportError("Change link", error);
    return { message: OFFLINE, at: Date.now() };
  }
}
