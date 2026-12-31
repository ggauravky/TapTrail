import "server-only";
import { clientNetwork } from "@/lib/security/network";
import { note } from "@/lib/security/events";

/**
 * The first check of all, before Redis and the database. It needs neither, so it costs
 * nothing and still works when a flood has used them up. Each server counts for itself.
 * A lecture hall can arrive at once. A script that goes on gets the steady rate.
 */
const rates = {
  /** Short links and pictures. */
  links: { burst: 600, perSecond: 10 },
  /** Pages. One visit asks for many parts, ahead of time too. */
  pages: { burst: 3000, perSecond: 50 },
  /** AI apps in the cloud bring many people through one address. */
  apps: { burst: 3000, perSecond: 50 },
} as const;

/** Enough for a wide attack, and a few megabytes at most. The one unseen for the longest goes first. */
const NETWORKS_MAX = 20_000;

type Bucket = { left: number; at: number };
const buckets = new Map<string, Bucket>();

/** Addresses stay in memory only, and are gone when the server stops. */
export function flooding(area: keyof typeof rates, headers: Headers, now = Date.now()): boolean {
  const network = clientNetwork(headers);
  // Vercel always says who asks. Without it, everybody would share one bucket.
  if (network === "unknown") return false;
  const { burst, perSecond } = rates[area];
  const key = `${area} ${network}`;
  const old = buckets.get(key);
  const left = old ? Math.min(burst, old.left + (Math.max(0, now - old.at) / 1000) * perSecond) : burst;
  // Set again, so the newest is last.
  buckets.delete(key);
  buckets.set(key, { left: Math.max(0, left - 1), at: now });
  if (buckets.size > NETWORKS_MAX) buckets.delete(buckets.keys().next().value!);
  if (left >= 1) return false;
  note("flood");
  return true;
}

export const slowDown = () =>
  new Response("Too many requests. Wait a minute, then try again.", {
    status: 429,
    headers: { "Cache-Control": "private, no-store", "Content-Type": "text/plain; charset=utf-8", "Retry-After": "60", "X-Robots-Tag": "noindex" },
  });
