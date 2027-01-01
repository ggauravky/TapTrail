import { randomInt } from "node:crypto";
// Relative, because next.config.ts reads this file too.
import { RESERVED } from "./name-rules";

export { checkAlias, isReserved, RESERVED, type Checked } from "./name-rules";

const BASE62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const CODE_LENGTH = 7;

export function randomCode(): string {
  let code = "";
  for (let i = 0; i < CODE_LENGTH; i++) code += BASE62[randomInt(BASE62.length)];
  return code;
}

/** For next.config.ts: every address that can be a short link, and no page of our own. */
export const SHORT_LINK_PATHS = `/:code((?!(?:${[...RESERVED].join("|")})$)[A-Za-z0-9-]+)`;

/** Cheap check before any lookup: could this path be a short link at all? */
export function isCodeShape(code: string): boolean {
  return /^[A-Za-z0-9](?:[A-Za-z0-9-]{1,48}[A-Za-z0-9])$/.test(code);
}
