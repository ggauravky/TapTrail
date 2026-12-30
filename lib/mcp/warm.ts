import "server-only";
import { db } from "@/lib/db";

/** The database falls asleep after five quiet minutes. */
const PAUSE = 4 * 60_000;

let last = -Infinity;

/**
 * Gets the sign-in server and a database connection ready before an app comes
 * back with its token. One app seemed to give up when its first answer took 2.4 seconds.
 * Run it only after an answer. Next to the first request of a new server it made
 * that request two seconds slower. Never fails: the request that needs these tries
 * again and reports the problem.
 */
export async function warmUp(): Promise<void> {
  const now = Date.now();
  if (now - last < PAUSE) return;
  last = now;
  const signIn = async () => (await import("@/lib/identity")).identity().$context;
  await Promise.allSettled([signIn(), db().$queryRaw`SELECT 1`]);
}
