import "server-only";
import { env } from "@/lib/env";
import type { FormState } from "@/lib/links/actions";
import { isBlockedDestination } from "@/lib/links/blocked-domains";
import { checkDestination } from "@/lib/links/destination";
import { hostOf } from "@/lib/links/host";
import { findLookalike } from "@/lib/links/lookalike";
import { ownHosts } from "@/lib/links/own-hosts";
import { note } from "@/lib/security/events";
import { findThreat } from "@/lib/security/safe-browsing";
import { threats } from "@/lib/security/threats";

/** The checks of an address, the same for the website and for AI assistants. */

export const BLOCKED_PLACE = "TapTrail does not allow links to this site.";

export const readDestination = (input: string) => checkDestination(input, ownHosts(env().NEXT_PUBLIC_APP_URL));

/** The form's answer when Google lists the address, or null. */
export async function checkThreat(url: string): Promise<Pick<FormState, "errors" | "threat"> | null> {
  const threat = await findThreat(url);
  if (threat) note("badAddress");
  return threat && { errors: { destination: `${threats[threat].warning} TapTrail does not allow it.` }, threat };
}

type Refusal = Pick<FormState, "errors" | "confirmHost" | "threat">;
type Doubt = Refusal | { report: string } | null;

/**
 * Stops addresses that imitate a well-known site. In doubtful cases the owner may
 * confirm the address, and the link then goes to the admins' report queue.
 */
export function checkLookalike(host: string, confirmed: string | null): Doubt {
  const found = findLookalike(host);
  if (!found) return null;
  if (found.certain) {
    return { errors: { destination: `This address imitates ${found.name}, so TapTrail does not allow it.` } };
  }
  if (confirmed === host) return { report: `Automatic check: ${host} looks like ${found.name}.` };
  return {
    errors: { destination: `This is not the usual address of ${found.name}. Check it for typos, then confirm it below.` },
    confirmHost: host,
  };
}

/** All checks for the address of a new link. Null means it may be used. */
export async function checkPlace(url: string, confirmed: string | null): Promise<Doubt> {
  if (await isBlockedDestination(url)) {
    note("badAddress");
    return { errors: { destination: BLOCKED_PLACE } };
  }
  const doubt = checkLookalike(hostOf(url), confirmed);
  if (doubt && !("report" in doubt)) return doubt;
  return (await checkThreat(url)) ?? doubt;
}
