import Bowser from "bowser";
import { isbot } from "isbot";
import { isOwnHost } from "@/lib/links/own-hosts";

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
    "WeChat",
    "QQ Browser",
    "Amazon Silk",
    "NAVER Whale Browser",
  ].map((name) => [name, name]),
)
  .set("Microsoft Edge", "Edge")
  .set("Samsung Internet for Android", "Samsung Internet")
  .set("Google Search", "Google app")
  .set("Miui", "Xiaomi Browser");
const systems = new Set(["Windows", "macOS", "Linux", "Android", "iOS", "Chrome OS", "HarmonyOS"]);

/** Names in Sec-CH-UA. Browsers built on Chrome list their own name beside "Chromium". */
const brands = new Map([
  ["Google Chrome", "Chrome"],
  ["Chromium", "Chromium"],
  ["Microsoft Edge", "Edge"],
  ["Brave", "Brave"],
  ["Opera", "Opera"],
  ["Vivaldi", "Vivaldi"],
  ["Samsung Internet", "Samsung Internet"],
  ["DuckDuckGo", "DuckDuckGo"],
  ["Yandex", "Yandex Browser"],
  ["YaBrowser", "Yandex Browser"],
]);
/** Any browser on the same engine can be called one of these. */
const general = new Set(["Chrome", "Chromium"]);
/** Never built on Chrome, so beside a hint one of these is a made-up user agent. */
const otherEngines = new Set(["Safari", "Firefox", "Internet Explorer"]);
const HINT_MAX = 512;

/**
 * The browser named by Sec-CH-UA, or null without a usable name. Chrome adds a
 * fake brand such as "Not;A=Brand" with changing punctuation, so only letters count.
 */
function hintedBrowser(headers: Headers): string | null {
  const hint = headers.get("sec-ch-ua")?.slice(0, HINT_MAX);
  if (!hint) return null;
  const names = Array.from(hint.matchAll(/"([^"]*)"\s*;\s*v=/g), (match) => match[1]).filter(
    (name) => !/^nota?brand$/i.test(name.replace(/[^a-z]/gi, "")),
  );
  const known = names.flatMap((name) => brands.get(name) ?? []);
  const own = known.find((name) => !general.has(name));
  if (own) return own;
  if (known.includes("Chrome")) return "Chrome";
  // Beside a name nobody knows, "Chromium" is only the engine.
  return known.length === names.length ? (known[0] ?? null) : null;
}

function hintedSystem(headers: Headers): string | null {
  const name = headers.get("sec-ch-ua-platform")?.slice(0, HINT_MAX).replace(/"/g, "").trim();
  if (name === "Chromium OS") return "Chrome OS";
  return name && systems.has(name) ? name : null;
}

export type Client = { device: Device; browser: string; os: string };

/**
 * What the browser says about itself: its hints first, then its user agent.
 * Unknown names become "Other". Safari and Firefox send no hints.
 */
export function clientOf(headers: Headers): Client {
  const agent = headers.get("user-agent");
  if (!agent) return { device: "OTHER", browser: "Other", os: "Other" };
  const parsed = Bowser.parse(agent);
  const browser = browsers.get(parsed.browser.name ?? "") ?? null;
  const os = parsed.os.name && systems.has(parsed.os.name) ? parsed.os.name : null;

  const hinted = hintedBrowser(headers);
  // The user agent can be more exact than a hint that only says "Chrome".
  const exact = browser !== null && !general.has(browser) && !otherEngines.has(browser);
  return {
    device: devices.get(parsed.platform.type) ?? "OTHER",
    browser: (hinted && general.has(hinted) && exact ? browser : (hinted ?? browser)) ?? "Other",
    // HarmonyOS phones call themselves Android in the hint.
    os: (os === "HarmonyOS" ? os : (hintedSystem(headers) ?? os)) ?? "Other",
  };
}

export type Place = { country: string | null; region: string | null };

/**
 * Where Vercel places the address. A region code means nothing without its
 * country: "WA" is Washington in the US and Western Australia in Australia.
 */
export function placeOf(headers: Headers): Place {
  const country = headers.get("x-vercel-ip-country")?.toUpperCase() ?? "";
  if (!/^[A-Z]{2}$/.test(country) || country === "XX") return { country: null, region: null };
  const region = headers.get("x-vercel-ip-country-region")?.toUpperCase() ?? "";
  return { country, region: /^[A-Z0-9]{1,3}$/.test(region) ? region : null };
}

/** Only the site name is kept; paths and queries can hold personal data. */
export function referrerHostOf(headers: Headers, appUrl: string): string | null {
  const referrer = headers.get("referer");
  if (!referrer) return null;
  try {
    const url = new URL(referrer);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (isOwnHost(url.hostname, appUrl)) return null;
    return url.hostname.toLowerCase().replace(/^www\./, "").slice(0, 255) || null;
  } catch {
    return null;
  }
}
