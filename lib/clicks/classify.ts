import Bowser from "bowser";
import { isbot } from "isbot";

export type TrafficType = "HUMAN" | "BOT" | "PREVIEW" | "HEAD" | "PREFETCH";
export type Device = "DESKTOP" | "MOBILE" | "TABLET" | "OTHER";

const PREVIEW_AGENTS =
  /facebookexternalhit|facebookcatalog|meta-externalagent|twitterbot|slackbot|slack-imgproxy|whatsapp\/|telegrambot|discordbot|linkedinbot|skypeuripreview|pinterestbot|redditbot|mastodon|bluesky|cardyb|iframely|embedly|vkshare|viber|snapchat.*preview|google-pagerenderer|applebot.*preview/i;

export function trafficType(method: string, headers: Headers): TrafficType {
  if (method === "HEAD") return "HEAD";

  const purpose = ["sec-purpose", "purpose", "x-purpose", "x-moz"]
    .map((name) => headers.get(name)?.toLowerCase() ?? "")
    .join(" ");
  if (/prefetch|prerender/.test(purpose) || headers.has("next-router-prefetch")) {
    return "PREFETCH";
  }
  if (/preview/.test(purpose)) return "PREVIEW";

  const agent = headers.get("user-agent") ?? "";
  if (PREVIEW_AGENTS.test(agent)) return "PREVIEW";
  if (!agent || isbot(agent)) return "BOT";
  return "HUMAN";
}

export function deviceOf(headers: Headers): Device {
  const agent = headers.get("user-agent");
  if (!agent) return "OTHER";
  switch (Bowser.parse(agent).platform.type) {
    case "desktop":
      return "DESKTOP";
    case "mobile":
      return "MOBILE";
    case "tablet":
      return "TABLET";
    default:
      return "OTHER";
  }
}

export function countryOf(headers: Headers): string | null {
  const country = headers.get("x-vercel-ip-country")?.toUpperCase();
  return country && /^[A-Z]{2}$/.test(country) && country !== "XX" ? country : null;
}

/** Only the site name is kept; paths and queries can hold personal data. */
export function referrerHostOf(headers: Headers, appUrl: string): string | null {
  const referrer = headers.get("referer");
  if (!referrer) return null;
  try {
    const url = new URL(referrer);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (url.hostname === new URL(appUrl).hostname) return null;
    return url.hostname.toLowerCase().replace(/^www\./, "").slice(0, 255) || null;
  } catch {
    return null;
  }
}
