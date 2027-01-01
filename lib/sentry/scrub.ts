/**
 * Takes personal data out of a text before it goes to Sentry. Errors from
 * libraries can quote an address, and links can carry anything after the "?".
 */
export function scrubText(text: string): string {
  return text
    .replace(/\b(\w+:\/\/)[^\s/@]+@/g, "$1")
    .replace(/[^\s@"'<>()=:,/]+(?:@|%40)[^\s@"'<>(),/&?]+\.[a-z]{2,}/gi, "[email]")
    .replace(/((?:https?:\/\/|\/)[^\s?#"'<>]*)[?#][^\s"'<>]*/gi, "$1")
    .replace(/\b(sess|user|client)_[A-Za-z0-9]{20,}/g, "$1_[id]")
    .replace(/\btt(api)?_[A-Za-z0-9]{8,}/g, "tt$1_[key]")
    .replace(/(?<![\d.])(?:\d{1,3}\.){3}\d{1,3}(?![\d.])/g, "[ip]")
    .replace(/(?<![\w:])(?:[\da-f]{1,4}:){3,7}(?::?[\da-f]{1,4})?(?![\w:])/gi, "[ip]");
}

/** The same for every text inside a value. */
export function scrub<T>(value: T, depth = 0): T {
  if (typeof value === "string") return scrubText(value) as T;
  if (!value || typeof value !== "object" || depth > 8) return value;
  if (Array.isArray(value)) return value.map((item) => scrub(item, depth + 1)) as T;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, scrub(item, depth + 1)]),
  ) as T;
}
