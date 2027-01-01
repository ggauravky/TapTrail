import { isReserved, toName } from "@/lib/links/name-rules";

/** Parts of an address that say where something is, and not what it is. */
const EMPTY_WORDS = new Set("default detail details edit event events form forms home html item items main page pages post posts preview product products shared view viewform watch".split(" "));

/** A short link should be short. People can still choose a longer name. */
const LONGEST = 30;
const whole = (name: string) => (name.length <= LONGEST ? name : name.slice(0, name.lastIndexOf("-", LONGEST)));

/** IDs and secrets, such as "1FAIpQLSd3x": letters and numbers in turn, a long word in mixed case, or one without an end. */
const looksRandom = (part: string) => {
  const words = part.split(/[^\p{L}\p{N}]+/u);
  return words.some((word) => word.length > 24 || (word.match(/\d+/g) ?? []).length > 1 || (word.length > 9 && (/\d/.test(word) || /\p{Ll}\p{Lu}/u.test(word))));
};

/**
 * A short name from the end of an address, or an empty text. Everyone can read a short link, so
 * it never uses what comes after "?" or "#", and nothing that looks like an ID.
 */
export function suggestName(address: string): string {
  let parts: string[];
  try {
    parts = new URL(address).pathname.split("/").filter(Boolean).map(decodeURIComponent);
  } catch {
    return "";
  }
  for (const part of parts.slice(-2).reverse()) {
    const plain = part.replace(/\.[a-z0-9]{2,5}$/i, "");
    if (looksRandom(plain)) continue;
    const name = whole(toName(plain) ?? "");
    if (name && !/^[\d-]+$/.test(name) && !EMPTY_WORDS.has(name) && !isReserved(name)) return name;
  }
  return "";
}
