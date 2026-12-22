import "server-only";
import { Redis } from "@upstash/redis";
import { env } from "@/lib/env";

let client: Redis | undefined;

/** Local, preview and production share one free database, so keys carry the environment. */
export const redisKey = (key: string) => `${process.env.VERCEL_ENV ?? "local"}:${key}`;

/** Short timeout: a slow cache must not hold up a redirect. */
export function redis(): Redis {
  return (client ??= new Redis({
    url: env().UPSTASH_REDIS_REST_URL,
    token: env().UPSTASH_REDIS_REST_TOKEN,
    retry: { retries: 1, backoff: () => 50 },
    signal: () => AbortSignal.timeout(1500),
    enableTelemetry: false,
  }));
}
