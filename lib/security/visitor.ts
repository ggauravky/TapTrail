import { createHmac } from "node:crypto";

export function utcDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Vercel overwrites these headers, so a visitor cannot choose the value. */
export function clientIp(headers: Headers): string {
  return (
    headers.get("x-vercel-forwarded-for") ??
    headers.get("x-real-ip") ??
    headers.get("x-forwarded-for") ??
    "unknown"
  )
    .split(",")[0]
    .trim();
}

/**
 * One-way keyed hash. The scope and day are part of the input, so hashes
 * cannot be joined across links or across days. The IP is never stored.
 */
export function visitorHash(
  secret: string,
  input: { scope: string; day: string; ip: string; agent: string },
): string {
  return createHmac("sha256", secret)
    .update(JSON.stringify([input.scope, input.day, input.ip, input.agent]))
    .digest("base64url");
}
