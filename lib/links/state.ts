export type LinkState = "on" | "off" | "expired" | "full";

export type LinkRules = {
  disabledAt: Date | null;
  expiresAt: Date | null;
  clickLimit: number | null;
  totalClicks: number;
};

/** The same rules as the SQL in lib/clicks/record.ts, which has the last word. */
export function linkState(link: LinkRules, now: Date): LinkState {
  if (link.disabledAt) return "off";
  if (link.expiresAt && link.expiresAt <= now) return "expired";
  if (link.clickLimit !== null && link.totalClicks >= link.clickLimit) return "full";
  return "on";
}
