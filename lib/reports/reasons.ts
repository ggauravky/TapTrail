import type { ReportReason } from "@/lib/generated/prisma/enums";
import { isOwnHost } from "@/lib/links/own-hosts";

export const reasonNames: Record<ReportReason, string> = {
  PHISHING: "Phishing or fraud",
  MALWARE: "Harmful software",
  SPAM: "Spam",
  ILLEGAL: "Illegal content",
  OTHER: "Something else",
};

export const DETAILS_MAX = 1000;

export const isReason = (value: string): value is ReportReason => Object.hasOwn(reasonNames, value);

/** The name of a bio page, from its address or written as @name. */
export function pageNameFrom(input: string, appUrl: string): string | null {
  const text = input.trim();
  const plain = /^@([A-Za-z0-9-]+)$/.exec(text);
  if (plain) return plain[1];
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    if (url.host !== new URL(appUrl).host && !isOwnHost(url.host, appUrl)) return null;
    return /^\/(?:@|%40)([A-Za-z0-9-]+)\/?$/.exec(url.pathname)?.[1] ?? null;
  } catch {
    return null;
  }
}

/** Accepts a whole short link or only its name, and returns the name. */
export function codeFrom(input: string, appUrl: string): string | null {
  const text = input.trim();
  if (/^[A-Za-z0-9-]+$/.test(text)) return text;
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    if (url.host !== new URL(appUrl).host && !isOwnHost(url.host, appUrl)) return null;
    return /^\/([A-Za-z0-9-]+)\/?$/.exec(url.pathname)?.[1] ?? null;
  } catch {
    return null;
  }
}
