import { runChecks } from "@/lib/checks/run";
import { mayRun, part } from "@/lib/cron";

/** The most that Vercel's free plan allows. The run itself stops earlier, see lib/checks/run.ts. */
export const maxDuration = 300;

/** Looks for broken links once a day, see vercel.json. Running it again takes the links that are due next. */
export async function GET(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  if (!mayRun(request)) return new Response(null, { status: 401, headers });
  const run = await part("Broken link check", runChecks());
  return Response.json(run ?? { failed: true }, { status: run ? 200 : 500, headers });
}
