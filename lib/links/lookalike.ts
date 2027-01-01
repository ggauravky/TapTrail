import { domainToUnicode } from "node:url";

/**
 * Names that phishing pages copy most, with endings they really use besides
 * .com, .net, .org and country endings such as .in or .co.uk.
 */
const BRANDS: Record<string, { name: string; endings?: string[] }> = {
  amazon: { name: "Amazon", endings: ["dev", "jobs", "science"] },
  apple: { name: "Apple", endings: ["news"] },
  bankofamerica: { name: "Bank of America" },
  binance: { name: "Binance" },
  coinbase: { name: "Coinbase" },
  discord: { name: "Discord" },
  dropbox: { name: "Dropbox", endings: ["tech"] },
  facebook: { name: "Facebook" },
  github: { name: "GitHub", endings: ["blog", "dev"] },
  google: { name: "Google", endings: ["dev"] },
  hdfcbank: { name: "HDFC Bank", endings: ["bank"] },
  icicibank: { name: "ICICI Bank", endings: ["bank"] },
  icloud: { name: "iCloud" },
  instagram: { name: "Instagram" },
  linkedin: { name: "LinkedIn" },
  metamask: { name: "MetaMask" },
  microsoft: { name: "Microsoft" },
  netflix: { name: "Netflix", endings: ["shop"] },
  onlinesbi: { name: "State Bank of India", endings: ["sbi"] },
  outlook: { name: "Outlook" },
  paypal: { name: "PayPal" },
  paytm: { name: "Paytm" },
  phonepe: { name: "PhonePe" },
  roblox: { name: "Roblox" },
  steamcommunity: { name: "Steam" },
  steampowered: { name: "Steam" },
  taptrail: { name: "TapTrail" },
  telegram: { name: "Telegram", endings: ["dog"] },
  wellsfargo: { name: "Wells Fargo" },
  whatsapp: { name: "WhatsApp" },
};

/** Real companies whose own name is one letter away from one above. */
const REAL_NEIGHBOURS = new Set(["paypay", "applet", "apples", "goggle", "outlooks"]);

/** Words that turn a brand name into bait: paypal-login, secure-paypal. */
const BAIT = new Set(
  `account accounts alert auth bank billing claim confirm customer free gift help id kyc login
  logon online pay payment prize recover refund reset reward rewards secure security service
  signin support unlock update verification verify wallet`.split(/\s+/),
);

/** Letters of other alphabets that look like Latin ones. */
const TWINS: Record<string, string> = {
  а: "a", ɑ: "a", α: "a", в: "b", с: "c", ϲ: "c", ԁ: "d", е: "e", ε: "e", һ: "h", і: "i", ι: "i", ı: "i",
  ј: "j", к: "k", κ: "k", ӏ: "l", м: "m", н: "h", ո: "n", о: "o", ο: "o", օ: "o", р: "p", ρ: "p", ԛ: "q",
  г: "r", ѕ: "s", т: "t", τ: "t", υ: "u", ս: "u", ν: "v", ѵ: "v", ԝ: "w", х: "x", χ: "x", у: "y", ɡ: "g",
};
const DIGITS: Record<string, string> = { "0": "o", "1": "l", "3": "e", "4": "a", "5": "s", "7": "t" };

/** How a label reads at a glance. "1" can pass for both l and i, so there are two readings. */
export function readings(label: string): string[] {
  const latin = Array.from(label.normalize("NFD").replace(/\p{M}/gu, ""), (c) => TWINS[c] ?? c).join("");
  const plain = latin.replace(/[013457]/g, (c) => DIGITS[c]);
  const withI = latin.replace(/1/g, "i").replace(/[03457]/g, (c) => DIGITS[c]);
  return [...new Set([latin, plain, withI, plain.replaceAll("rn", "m").replaceAll("vv", "w")])];
}

/** True when one letter was added, left out, changed, or two neighbours were swapped. */
function oneAway(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let start = 0;
  while (start < a.length && a[start] === b[start]) start++;
  const [restA, restB] = [a.slice(start), b.slice(start)];
  return (
    restA.slice(1) === restB.slice(1) ||
    restA.slice(1) === restB ||
    restA === restB.slice(1) ||
    (restA[0] === restB[1] && restA[1] === restB[0] && restA.slice(2) === restB.slice(2))
  );
}

/** For names of pages: a brand itself, a disguised one, or one with a word such as "support". */
export function copiesBrand(name: string): string | null {
  const words = name.split("-");
  const joined = words.join("");
  for (const [brand, { name: real }] of Object.entries(BRANDS)) {
    if (words.some((word) => readings(word).includes(brand)) && (words.length === 1 || words.some((word) => BAIT.has(word)))) return real;
    for (const reading of readings(joined)) {
      if (reading === brand) return real;
      if (reading.startsWith(brand) && BAIT.has(reading.slice(brand.length))) return real;
      if (reading.endsWith(brand) && BAIT.has(reading.slice(0, -brand.length))) return real;
    }
  }
  return null;
}

const COMMON = new Set(["com", "net", "org"]);
const isCountry = (label: string) => /^[a-z]{2}$/.test(label);
const SECOND_LEVEL = new Set(["co", "com", "net", "org", "gov", "ac", "edu"]);

export type Lookalike = { name: string; certain: boolean };

/**
 * Finds hosts that pretend to be a well-known site. "certain" means a disguise
 * with no honest use, such as paypa1.com or paypal.com.other.example. The others
 * may be harmless, so their owner is asked and an admin takes a look.
 */
export function findLookalike(host: string): Lookalike | null {
  if (host.startsWith("[") || /^[\d.]+$/.test(host)) return null;
  const labels = (domainToUnicode(host) || host).toLowerCase().split(".");
  const suffix = labels.length > 2 && isCountry(labels.at(-1)!) && SECOND_LEVEL.has(labels.at(-2)!) ? 2 : 1;
  const main = labels.length - suffix - 1;
  if (main < 0) return null;

  const own = Object.hasOwn(BRANDS, labels[main]) ? BRANDS[labels[main]] : null;
  const ending = labels.at(-1)!;
  const real = own && (suffix === 2 || COMMON.has(ending) || isCountry(ending) || own.endings?.includes(ending));
  // Below github.io anyone can publish, so those names are still checked.
  if (real && host !== "github.io" && !host.endsWith(".github.io")) return null;

  let doubt: Lookalike | null = null;
  for (const [index, label] of labels.slice(0, main + 1).entries()) {
    // paypal.com.other.example: the real address, followed by the true one.
    if (index < main && Object.hasOwn(BRANDS, label) && COMMON.has(labels[index + 1])) {
      return { name: BRANDS[label].name, certain: true };
    }
    if (REAL_NEIGHBOURS.has(label) || (real && index === main)) continue;
    const words = label.split("-");
    for (const [brand, { name }] of Object.entries(BRANDS)) {
      if (label !== brand && readings(label).includes(brand)) return { name, certain: true };
      const hidden = words.some((word) => word !== brand && readings(word).includes(brand));
      if (hidden && words.some((word) => BAIT.has(word))) return { name, certain: true };
      doubt ??=
        (index === main && label === brand) ||
        (words.includes(brand) && words.some((word) => BAIT.has(word))) ||
        (label.startsWith(brand) && BAIT.has(label.slice(brand.length))) ||
        (label.endsWith(brand) && BAIT.has(label.slice(0, -brand.length))) ||
        (brand.length >= 6 && oneAway(label, brand))
          ? { name, certain: false }
          : null;
    }
  }
  return doubt;
}
