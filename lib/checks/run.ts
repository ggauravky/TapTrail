import "server-only";
import type { Outcome, Result } from "@/lib/checks/result";
import { dueLinks, saveCheck, type DueLink } from "@/lib/checks/store";
import { visit } from "@/lib/checks/visit";
import { reportError } from "@/lib/errors";

/** Links in one night. With one check a week for each link, that covers about 1,400. */
const BATCH = 200;
/** Different websites at the same time. */
const AT_ONCE = 10;
/** No new check starts after this. Vercel ends the function at 300 seconds. */
const BUDGET_MS = 230_000;
/** Between two visits to the same website. */
const PAUSE_MS = 1_000;

const nap = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export type Run = Record<Result, number> & { due: number; saved: number };

/** Looks at one batch. Links of the same website wait for each other; the same address is opened once. */
export async function runChecks(started: number = Date.now(), pause: number = PAUSE_MS): Promise<Run> {
  const links = await dueLinks(new Date(started), BATCH);
  const run: Run = { due: links.length, saved: 0, ok: 0, failed: 0, unknown: 0 };
  const sites = [...Map.groupBy(links, (link) => link.host).values()];
  const errors: unknown[] = [];

  const checkSite = async (site: DueLink[]) => {
    const seen = new Map<string, Outcome>();
    for (const link of site) {
      if (Date.now() - started > BUDGET_MS) return;
      let outcome = seen.get(link.destination);
      if (!outcome) {
        if (seen.size > 0) await nap(pause);
        outcome = await visit(link.destination);
        seen.set(link.destination, outcome);
      }
      try {
        if (await saveCheck(link, outcome, new Date())) {
          run.saved++;
          run[outcome.result]++;
        }
      } catch (error) {
        errors.push(error);
      }
    }
  };
  const worker = async () => {
    for (let site = sites.shift(); site; site = sites.shift()) await checkSite(site);
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  // One message for the whole night, not one for each link.
  if (errors.length > 0) await reportError("Saving link checks", errors[0]);
  return run;
}
