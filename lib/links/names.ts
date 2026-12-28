import { randomInt } from "node:crypto";
import { isReserved } from "@/lib/links/code";

/** Shorter than the 50 the database allows, which leaves room for "-2". */
const LONGEST = 40;

/**
 * Turns an idea such as "Résumé 2026!" into a short name, or null when nothing
 * usable is left. Long numbers are often a phone number or an ID, and everyone
 * can read a short link, so those give null too.
 */
export function toName(idea: string): string | null {
  const name = idea
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, LONGEST)
    .replace(/^-+|-+$/g, "");
  return name.length < 3 || /\d{7,}/.test(name.replaceAll("-", "")) ? null : name;
}

/** Close variants, best first. */
export const numbered = (name: string) => [2, 3, 4, 5, 6, 7, 8, 9].map((number) => `${name}-${number}`);

/** What to offer when the name someone chose is taken. They pick, so these may differ more. */
export function ideasFor(name: string, year: number): string[] {
  const base = name.slice(0, LONGEST).replace(/-+$/, "");
  return [`${base}-link`, `my-${base}`, `${base}-${year}`, ...numbered(base)].filter((idea) => !isReserved(idea));
}

const LETTERS = "abcdefghjkmnpqrstuvwxyz23456789";
/** For a name whose close variants are all taken. */
export const withRandomEnd = (name: string) =>
  `${name}-${Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join("")}`;
