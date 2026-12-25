import { createHash, timingSafeEqual } from "node:crypto";
import { findMismatches, forgetNetworks, markAutomated, type Mismatch } from "@/lib/clicks/daily";
import { env } from "@/lib/env";
import { reportError } from "@/lib/errors";

const SHOWN = 5;
const digest = (text: string) => createHash("sha256").update(text).digest();

/** Vercel sends the secret with every run. Without one set, nobody gets in. */
function mayRun(request: Request): boolean {
  const secret = env().CRON_SECRET;
  return secret !== "" && timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest(`Bearer ${secret}`));
}

/** Link IDs and numbers only: this goes to Sentry. */
function asError(found: Mismatch[]): Error {
  const lines = found
    .slice(0, SHOWN)
    .map(({ linkId, day, what, counted, stored }) => `link ${linkId}, ${day ?? "all days"}, ${what}: counted ${counted}, stored ${stored}`);
  const error = new Error(`${found.length} click counts do not match. ${lines.join("; ")}`);
  error.name = "ClickCountMismatch";
  return error;
}

/** Runs each part even when another fails, and says so in Sentry. */
async function part<T>(where: string, work: Promise<T>): Promise<T | null> {
  try {
    return await work;
  } catch (error) {
    await reportError(where, error);
    return null;
  }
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
