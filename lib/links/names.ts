import { randomInt } from "node:crypto";
import { isReserved, LONGEST } from "@/lib/links/name-rules";

export { toName } from "@/lib/links/name-rules";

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
