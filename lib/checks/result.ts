/** Results of the broken link check, in words for the browser and the server. */

export const results = ["ok", "failed", "unknown"] as const;
export type Result = (typeof results)[number];
export type Reason = "domain" | "gone" | "down" | "refused" | "timeout" | "connection" | "certificate" | "redirects" | "address";
export type Outcome = { result: Result; reason: Reason | null; status: number | null };

/** Failed checks, each on another day, before a link counts as broken. */
export const FAILED_DAYS = 3;

export type CheckRow = {
  destination: string;
  paused: boolean;
  checkedAt: Date | null;
  result: string | null;
  reason: string | null;
  status: number | null;
  failedDays: number;
};

/** What the page of a link shows. */
export type LinkCheckView = {
  paused: boolean;
  checkedAt: string | null;
  result: Result | null;
  reason: Reason | null;
  status: number | null;
  failedDays: number;
};

/** A result for an earlier address of the link says nothing about the new one. */
export function toCheck(row: CheckRow | null, destination: string): LinkCheckView {
  const same = row !== null && row.destination === destination && row.checkedAt !== null;
  return {
    paused: row?.paused ?? false,
    checkedAt: same ? row.checkedAt!.toISOString() : null,
    result: same ? (row.result as Result) : null,
    reason: same ? (row.reason as Reason | null) : null,
    status: same ? row.status : null,
    failedDays: same ? row.failedDays : 0,
  };
}

/** The same rule as `broken` in lib/checks/store.ts. */
export const isBroken = (check: LinkCheckView) => !check.paused && check.result === "failed" && check.failedDays >= FAILED_DAYS;

const reasons: Record<Reason, string> = {
  domain: "The site's name does not exist any more.",
  gone: "The site says that this page does not exist.",
  down: "The site answers with an error.",
  refused: "The site does not let programs look at this page. It may work well for people.",
  timeout: "The site did not answer in time.",
  connection: "TapTrail could not connect to the site.",
  certificate: "The site's certificate could not be verified.",
  redirects: "The site sent TapTrail on too often, or to no valid address.",
  address: "TapTrail does not open addresses like this one.",
};
export const reasonText = (reason: Reason, status: number | null) =>
  status === null ? reasons[reason] : `${reasons[reason]} (Code ${status})`;
