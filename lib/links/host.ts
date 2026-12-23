const MAX_LENGTH = 253;

/** Lower case and without the trailing dot, which leads to the same site. */
export const hostOf = (url: string) => new URL(url).hostname.replace(/\.$/, "");

/** The host and every domain above it: a.b.example, b.example, example. */
export function domainsAbove(host: string): string[] {
  const parts = host.split(".");
  return parts.map((_, index) => parts.slice(index).join("."));
}

/** Reads a domain or a whole address as an admin may paste it, or returns null. */
export function cleanDomain(input: string): string | null {
  const text = input.trim();
  if (!text || /\s/.test(text)) return null;
  try {
    const host = hostOf(/^https?:\/\//i.test(text) ? text : `https://${text}`).replace(/^www\./, "");
    // A bare ending such as "com" would block most of the web.
    if (host.length > MAX_LENGTH || (!host.includes(".") && !host.startsWith("["))) return null;
    return host;
  } catch {
    return null;
  }
}
