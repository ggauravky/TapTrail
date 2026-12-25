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

const devices = new Map<string | undefined, Device>([
  ["desktop", "DESKTOP"],
  ["mobile", "MOBILE"],
  ["tablet", "TABLET"],
]);

/** The parser can return any text a visitor sends as a name, so only these are kept. */
const browsers = new Map(
  [
    "Chrome",
    "Safari",
    "Firefox",
    "Opera",
    "Brave",
    "Vivaldi",
    "DuckDuckGo",
    "Chromium",
    "Internet Explorer",
    "UC Browser",
    "Yandex Browser",
    "HeyTap Browser",
    "Vivo Browser",
  ].map((name) => [name, name]),
)
  .set("Microsoft Edge", "Edge")
  .set("Samsung Internet for Android", "Samsung Internet")
  .set("Google Search", "Google app")
  .set("Miui", "Xiaomi Browser");
const systems = new Set(["Windows", "macOS", "Linux", "Android", "iOS", "Chrome OS", "HarmonyOS"]);

export type Client = { device: Device; browser: string; os: string };

/** What the browser says about itself. Unknown names become "Other". */
export function clientOf(headers: Headers): Client {
  const agent = headers.get("user-agent");
  if (!agent) return { device: "OTHER", browser: "Other", os: "Other" };
  const { platform, browser, os } = Bowser.parse(agent);
  return {
    device: devices.get(platform.type) ?? "OTHER",
    browser: browsers.get(browser.name ?? "") ?? "Other",
    os: os.name && systems.has(os.name) ? os.name : "Other",
  };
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
