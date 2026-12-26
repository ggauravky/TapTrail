export type LinkState = "on" | "blocked" | "off" | "expired" | "full";

export type LinkRules = {
  /** Set by an admin, on the link or on everything its owner made. */
  blockedAt: Date | null;
  owner: { blockedAt: Date | null; deletedAt: Date | null };
  disabledAt: Date | null;
  expiresAt: Date | null;
  clickLimit: number | null;
  totalClicks: number;
};

/**
 * For links that are not deleted. The same rules as the SQL in lib/clicks/record.ts, which
 * has the last word.
 */
export function linkState(link: LinkRules, now: Date): LinkState {
  if (link.blockedAt || link.owner.blockedAt) return "blocked";
  if (link.disabledAt || link.owner.deletedAt) return "off";
  if (link.expiresAt && link.expiresAt <= now) return "expired";
  if (link.clickLimit !== null && link.totalClicks >= link.clickLimit) return "full";
  return "on";
}
