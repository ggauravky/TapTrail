import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";
import { reportError } from "@/lib/errors";

const digest = (text: string) => createHash("sha256").update(text).digest();

/** Vercel sends the secret with every run. Without one set, nobody gets in. */
export function mayRun(request: Request): boolean {
  const secret = env().CRON_SECRET;
  return secret !== "" && timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest(`Bearer ${secret}`));
}

/** Runs each part even when another fails, and says so in Sentry. */
export async function part<T>(where: string, work: Promise<T>): Promise<T | null> {
  try {
    return await work;
  } catch (error) {
    await reportError(where, error);
    return null;
  }
}
