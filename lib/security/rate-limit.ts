import "server-only";
import { Ratelimit } from "@upstash/ratelimit";
import { redis, redisKey } from "@/lib/redis";

const rules = {
  /** New links per user. */
  createMinute: [10, "1 m"],
  createDay: [200, "1 d"],
  /** Extra limits when the browser check is missing, so ad blockers don't lock anyone out. */
  uncheckedMinute: [3, "1 m"],
  uncheckedDay: [30, "1 d"],
  /** Edits, and turning links on or off, per user. */
  change: [60, "1 m"],
  /** Lookups that miss the cache, per visitor: slows down code guessing. */
  miss: [60, "1 m"],
  /** Stored clicks per IP and link: stops inflated numbers, with room for shared networks. */
  click: [60, "1 m"],
  /** Password tries per visitor and link. The right password starts the count again. */
  password: [10, "10 m"],
  /** CSV downloads per user. */
  export: [10, "1 m"],
  /** Changes per admin. */
  admin: [30, "1 m"],
  /** Reports per visitor. */
  report: [5, "10 m"],
  /** Reports without the browser check: per visitor, and from everyone together. */
  uncheckedReport: [2, "1 d"],
  uncheckedReports: [20, "1 h"],
} as const;

const limiters = new Map<string, Ratelimit>();

function limiter(rule: keyof typeof rules): Ratelimit {
  let found = limiters.get(rule);
  if (!found) {
    const [tokens, window] = rules[rule];
    found = new Ratelimit({
      redis: redis(),
      limiter: Ratelimit.slidingWindow(tokens, window),
      prefix: redisKey(`limit:${rule}`),
      analytics: false,
    });
    limiters.set(rule, found);
  }
  return found;
}

/** Throws when Redis is unreachable; each caller decides what that means. */
export async function allowed(rule: keyof typeof rules, key: string): Promise<boolean> {
  return (await limiter(rule).limit(key)).success;
}

export async function forget(rule: keyof typeof rules, key: string): Promise<void> {
  await limiter(rule).resetUsedTokens(key);
}
