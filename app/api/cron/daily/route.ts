import { findMismatches, forgetNetworks, markAutomated, type Mismatch } from "@/lib/clicks/daily";
import { mayRun, part } from "@/lib/cron";
import { reportError } from "@/lib/errors";

const SHOWN = 5;

/** Link IDs and numbers only: this goes to Sentry. */
function asError(found: Mismatch[]): Error {
  const lines = found
    .slice(0, SHOWN)
    .map(({ linkId, day, what, counted, stored }) => `link ${linkId}, ${day ?? "all days"}, ${what}: counted ${counted}, stored ${stored}`);
  const error = new Error(`${found.length} click counts do not match. ${lines.join("; ")}`);
  error.name = "ClickCountMismatch";
  return error;
}

/** Once a day, see vercel.json. Running it again changes nothing more. */
export async function GET(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  if (!mayRun(request)) return new Response(null, { status: 401, headers });

  const now = new Date();
  const mismatches = await part("Daily check", findMismatches(now));
  if (mismatches?.length) await reportError("Daily check", asError(mismatches));
  const marked = await part("Marking automated clicks", markAutomated(now));
  const forgotten = await part("Clearing network codes", forgetNetworks(now));

  const failed = mismatches === null || marked === null || forgotten === null;
  return Response.json({ mismatches: mismatches?.length ?? null, marked, forgotten }, { status: failed ? 500 : 200, headers });
}
