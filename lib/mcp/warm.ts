import "server-only";
import { db } from "@/lib/db";
import { loadKeys } from "@/lib/mcp/token";

/** The database falls asleep after five quiet minutes. */
const PAUSE = 4 * 60_000;

let last = -Infinity;

/**
 * Gets Clerk's keys and a database connection before an app comes back with its
 * token. One app seemed to give up when its first answer took 2.4 seconds.
 * Run it only after an answer. Next to the first request of a new server it made
 * that request two seconds slower. Never fails: the request that needs these tries
 * again and reports the problem.
 */
export async function warmUp(): Promise<void> {
  const now = Date.now();
  if (now - last < PAUSE) return;
  last = now;
  await Promise.allSettled([loadKeys(), db().$queryRaw`SELECT 1`]);
}
