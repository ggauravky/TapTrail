import "server-only";
import { Ratelimit } from "@upstash/ratelimit";
import { reportError } from "@/lib/errors";
import { redis, redisKey } from "@/lib/redis";
import { note } from "@/lib/security/events";

const rules = {
  /** New links per user. */
  createMinute: [10, "1 m"],
  createDay: [200, "1 d"],
  /** Extra limits when the browser check is missing, so ad blockers don't lock anyone out. */
  uncheckedMinute: [3, "1 m"],
  uncheckedDay: [30, "1 d"],
  /** Edits, and turning links on or off, per user. */
  change: [60, "1 m"],
  /** "Check now" for broken links: per user, and per website from everyone together. */
  check: [20, "10 m"],
  checkSite: [30, "10 m"],
  /** Addresses that lead nowhere, per network: slows down code guessing. */
  miss: [60, "1 m"],
  /** Password tries per visitor and link. The right password starts the count again. */
  password: [10, "10 m"],
  /** Wrong passwords per link, from everywhere together. So many networks cannot share the guessing. */
  passwordLink: [1000, "10 m"],
  /** Saved QR styles and brand kits per user. */
  qr: [30, "1 m"],
  /** Image links per user, on top of the limits for new links. */
  imageDay: [30, "1 d"],
  /** Views of one picture per network. A lecture hall may share one address. */
  image: [600, "10 m"],
  /** CSV downloads per user. */
  export: [10, "1 m"],
  /** Requests of an AI assistant, per API key. */
  mcp: [60, "1 m"],
  /** New links per user through assistants, which cannot pass the browser check. */
  mcpDay: [100, "1 d"],
  /** New links per user from CSV files. */
  importDay: [500, "1 d"],
  /** Files and batches of a CSV upload, per user. */
  importBatch: [60, "1 m"],
  /** Requests to the public API: per key, and per owner of the links each day. */
  api: [60, "1 m"],
  apiDay: [1000, "1 d"],
  /** Teams: everything about members and invites, and accepting an invite, per user. */
  team: [30, "1 m"],
  inviteDay: [40, "1 d"],
  /** Saved drafts and name checks of a bio page, per user. The editor saves while people type. */
  draft: [120, "1 m"],
  /** Requests with a wrong key, per network. Good keys from the same network still work. */
  wrongKey: [20, "1 m"],
  /** New API keys per user, and those made without the browser check. */
  keyDay: [20, "1 d"],
  uncheckedKeyDay: [2, "1 d"],
  /** Starts of signing in, per network. A whole school or office may share one address and arrive at once. */
  signIn: [300, "10 m"],
  /** The same for passkeys, counted apart so neither way in can shut the other. */
  passkey: [300, "10 m"],
  /** Addresses from the landing page that wait for a sign-in, per network. They make no link yet. */
  paste: [300, "10 m"],
  /** Passkeys added, renamed or removed, per user. */
  passkeyChange: [30, "1 h"],
  /** Apps that introduce themselves, per network. An app in the cloud does so for each of its people. */
  register: [60, "10 m"],
  /** Changes per admin. */
  admin: [30, "1 m"],
  /** Reports per visitor. */
  report: [5, "10 m"],
  /** Reports without the browser check: per visitor, and from everyone together. */
  uncheckedReport: [2, "1 d"],
  uncheckedReports: [20, "1 h"],
} as const;

/**
 * Counted clicks per network and link. A campus or a mobile network shares one
 * address, and its phones often send the same browser name, so a whole lecture
 * hall may arrive at once. After such a burst, 60 a minute are counted: a script
 * that never stops gets no more than that.
 */
export const CLICK_BURST = 500;
const clicks = () => Ratelimit.tokenBucket(1, "1 s", CLICK_BURST);

const limiters = new Map<string, Ratelimit>();

export type Rule = keyof typeof rules | "click";

/** Uses of these may be given back, so the library must not remember a "no" until the window ends. */
const returnable = new Set<Rule>(["createMinute", "createDay", "mcpDay", "importDay"]);

function limiter(rule: Rule): Ratelimit {
  let found = limiters.get(rule);
  if (!found) {
    found = new Ratelimit({
      redis: redis(),
      limiter: rule === "click" ? clicks() : Ratelimit.slidingWindow(rules[rule][0], rules[rule][1]),
      // The old "click" keys hold another shape, so this limit has its own name.
      prefix: redisKey(`limit:${rule === "click" ? "burst" : rule}`),
      analytics: false,
      ...(returnable.has(rule) && { ephemeralCache: false as const }),
    });
    limiters.set(rule, found);
  }
  return found;
}

/** True once nothing is left. Asking uses up nothing. */
export async function usedUp(rule: Rule, key: string): Promise<boolean> {
  return (await limiter(rule).getRemaining(key)).remaining <= 0;
}

/** Limits with the user's ID as their key. The others only know a coded network, which is never kept. */
const perUser = new Set<Rule>([
  "createMinute", "createDay", "uncheckedMinute", "uncheckedDay", "change", "qr", "imageDay", "export", "mcpDay", "keyDay", "uncheckedKeyDay", "passkeyChange", "admin", "importDay", "importBatch", "team", "inviteDay", "draft",
]);

/** What is left right now. Asking uses up nothing. */
export async function leftOf(rule: Rule, key: string): Promise<{ left: number; limit: number }> {
  const { remaining, limit } = await limiter(rule).getRemaining(key);
  return { left: Math.max(0, remaining), limit };
}

/** Throws when Redis is unreachable; each caller decides what that means. */
export async function allowed(rule: Rule, key: string): Promise<boolean> {
  const { success } = await limiter(rule).limit(key);
  if (!success) note(rule, perUser.has(rule) ? key : "");
  return success;
}

/** The same, with what is left and when the window ends. For answers that say so. */
export async function take(rule: Rule, key: string): Promise<{ ok: boolean; limit: number; left: number; reset: number }> {
  const { success, limit, remaining, reset } = await limiter(rule).limit(key);
  if (!success) note(rule, perUser.has(rule) ? key : "");
  return { ok: success, limit, left: Math.max(0, remaining), reset };
}

/**
 * Takes one use of every rule, or of none: a "no" from one of them must not use
 * up the others. Returns the rule that said no, or null.
 */
export async function takeAll<R extends Rule>(wanted: readonly R[], key: string): Promise<R | null> {
  const answers = await Promise.allSettled(wanted.map((rule) => allowed(rule, key)));
  const taken = wanted.filter((_, index) => {
    const answer = answers[index];
    return answer.status === "fulfilled" && answer.value;
  });
  if (taken.length === wanted.length) return null;
  await giveBack(taken, key);
  const failed = answers.find((answer) => answer.status === "rejected");
  if (failed) throw failed.reason;
  return wanted.find((rule) => !taken.includes(rule)) ?? null;
}

/** For uses that led to nothing. */
export async function giveBack(taken: readonly Rule[], key: string): Promise<void> {
  try {
    await Promise.all(taken.map((rule) => limiter(rule).limit(key, { rate: -1 })));
  } catch (error) {
    await reportError("Give back limit", error);
  }
}

export async function forget(rule: Rule, key: string): Promise<void> {
  await limiter(rule).resetUsedTokens(key);
}
