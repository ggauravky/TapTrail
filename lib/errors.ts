import "server-only";
import { z } from "zod";
import { redis, redisKey } from "@/lib/redis";

const KEEP = 50;
const PER_MINUTE = 20;
const key = () => redisKey("errors");

const entry = z.object({ at: z.string(), where: z.string(), what: z.string() });
export type ErrorEntry = z.infer<typeof entry>;

let minute = 0;
let sent = 0;

/**
 * Logs an error and keeps it for the admin health panel. Only the place and the
 * error's name are kept: messages can contain addresses or personal data.
 */
export async function reportError(where: string, error?: unknown): Promise<void> {
  const what = error instanceof Error ? error.name : "Error";
  console.error(`${where}:`, what);

  // An outage must not turn into a flood of writes.
  const now = Math.floor(Date.now() / 60_000);
  if (now !== minute) [minute, sent] = [now, 0];
  if (++sent > PER_MINUTE) return;
  try {
    const value: ErrorEntry = { at: new Date().toISOString(), where: where.slice(0, 120), what: what.slice(0, 80) };
    await redis().pipeline().lpush(key(), value).ltrim(key(), 0, KEEP - 1).exec();
  } catch {
    // Redis may be the thing that failed. The console line above is still there.
  }
}

export async function recentErrors(): Promise<ErrorEntry[]> {
  const rows = await redis().lrange(key(), 0, KEEP - 1);
  return rows.flatMap((row) => entry.safeParse(row).data ?? []);
}
