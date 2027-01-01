import "server-only";
import { ownCampaign } from "@/lib/campaigns/queries";
import { reportError } from "@/lib/errors";
import type { FormState } from "@/lib/links/actions";
import { updateCache } from "@/lib/links/cache";
import { checkPlace, readDestination } from "@/lib/links/checks";
import { checkAlias } from "@/lib/links/code";
import { checkAccount, findSubmitted, insertLink, OFFLINE, speedMessages, TAKEN, touchUser } from "@/lib/links/create";
import { hostOf } from "@/lib/links/host";
import { hasErrors, readOptions } from "@/lib/links/options";
import { hashPassword } from "@/lib/security/password";
import { takeAll } from "@/lib/security/rate-limit";
import { Denied, type Space } from "@/lib/teams/space";

/**
 * Makes a link to an address, for the website, the API and CSV files. AI assistants
 * follow other steps (lib/mcp/shorten.ts), with the same checks and the same insertLink().
 */

const limitMessages = {
  ...speedMessages,
  mcpDay: "You reached today’s limit of 100 new links through the API and AI assistants. You can make more on the website.",
  importDay: "You reached today’s limit of 500 new links from files. The rest can go on tomorrow.",
};
export type NewLinkLimit = keyof typeof limitMessages;

export type Wish = {
  destination: string;
  /** Empty for a random code. */
  alias: string;
  /** Tags, end date, click limit and password, named as in the form. See optionData(). */
  options: FormData;
  confirmHost?: string;
  /** The same for every try of one wish, so it never becomes two links. */
  requestKey: string | null;
  campaignId?: string | null;
};
type Way = {
  limits: readonly NewLinkLimit[];
  /** Asked when everything else is fine. */
  last?: () => Promise<FormState | null>;
  /** A file names every row once: its link stays made, also when it was deleted since. */
  once?: boolean;
  /** The name is only a suggestion: when it is taken, the link gets a random code. */
  spare?: boolean;
};
export type Made =
  | { id: string; code: string; /** An earlier try made it. */ earlier: boolean }
  | { refused: FormState; limit?: NewLinkLimit };

/** The settings of a link in the form that readOptions() reads, so JSON and CSV follow the same rules. */
export function optionData(from: { tags?: string[]; expiresAt?: string | null; clickLimit?: number | string | null; password?: string | null }): FormData {
  const data = new FormData();
  for (const tag of from.tags ?? []) data.append("tag", tag);
  if (from.expiresAt) data.set("expiresAt", from.expiresAt);
  if (from.clickLimit !== undefined && from.clickLimit !== null) data.set("clickLimit", String(from.clickLimit));
  if (from.password) data.set("password", from.password);
  return data;
}

/** Everything about a wish that can be said without asking anyone. */
export function readWish(wish: Pick<Wish, "destination" | "alias" | "options">, now: Date) {
  const destination = readDestination(wish.destination);
  const alias = wish.alias.trim() ? checkAlias(wish.alias) : null;
  const { options, errors: optionErrors } = readOptions(wish.options, now);
  const errors: NonNullable<FormState["errors"]> = {
    ...optionErrors,
    destination: destination.ok ? undefined : destination.error,
    alias: alias && !alias.ok ? alias.error : undefined,
  };
  if (!destination.ok || (alias && !alias.ok) || hasErrors(errors)) return { errors };
  return { destination: destination.value, alias: alias?.value ?? null, options };
}

export async function makeLink(space: Space, wish: Wish, { limits, last, once = false, spare = false }: Way): Promise<Made> {
  const read = readWish(wish, new Date());
  if ("errors" in read) return { refused: { errors: read.errors } };
  const { destination, alias, options } = read;
  let { requestKey } = wish;

  try {
    const submitted = await findSubmitted(space.id, requestKey);
    if (submitted && (once || !submitted.deletedAt)) return { id: submitted.id, code: submitted.code, earlier: true };
    // Its link was deleted since, so sending the form again asks for a new one.
    if (submitted) requestKey = null;

    const tooFast = await takeAll(limits, space.userId);
    if (tooFast) return { refused: { message: limitMessages[tooFast] }, limit: tooFast };

    const [refused, doubt, campaign] = await Promise.all([
      checkAccount(space),
      checkPlace(destination, wish.confirmHost ?? null),
      wish.campaignId ? ownCampaign(space.id, wish.campaignId) : null,
    ]);
    if (refused) return { refused };
    if (doubt && !("report" in doubt)) return { refused: doubt };
    if (wish.campaignId && !campaign) return { refused: { message: "This campaign no longer exists. Choose another one." } };

    const late = await last?.();
    if (late) return { refused: late };

    await touchUser(space.id);
    const { password, ...rest } = options;
    const row = {
      ...rest,
      ownerId: space.id,
      destination,
      host: hostOf(destination),
      requestKey,
      campaignId: campaign?.id,
      passwordHash: password ? await hashPassword(password) : null,
      reports: doubt ? { create: { reason: "PHISHING" as const, details: doubt.report, destination } } : undefined,
    };
    const link = (await insertLink(row, alias, space)) ?? (spare ? await insertLink(row, null, space) : null);
    if (!link) return { refused: { errors: { alias: TAKEN } } };
    // An earlier visit to this code may have cached "no such link".
    await updateCache([link.code], false);
    return link;
  } catch (error) {
    if (error instanceof Denied) return { refused: { message: error.message } };
    await reportError("Create link", error);
    return { refused: { message: OFFLINE } };
  }
}
