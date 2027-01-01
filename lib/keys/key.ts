import { createHash, randomInt } from "node:crypto";

/** Starts every key, so people and secret scanners can tell what it is. */
const PREFIX = "tt_";
/** Keys of the public API. Neither kind works in place of the other. */
export const API_PREFIX = "ttapi_";
const LETTERS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
/** 43 of 62 characters are 256 random bits. */
const LENGTH = 43;
const shape = (prefix: string) => new RegExp(`^${prefix}[0-9A-Za-z]{${LENGTH}}$`);
const SHAPE = shape(PREFIX);
const API_SHAPE = shape(API_PREFIX);

/** Without "-" or "_" after the prefix, so a double click selects all of it. */
export function newKey(prefix = PREFIX): string {
  let key = prefix;
  for (let i = 0; i < LENGTH; i++) key += LETTERS[randomInt(LETTERS.length)];
  return key;
}

/**
 * A fast hash is enough here, unlike for passwords: nobody can try out 256
 * random bits, and the same key always gives the same hash to look up.
 */
export const hashKey = (key: string) => createHash("sha256").update(key).digest("hex");

/**
 * The key from "Authorization: Bearer <key>", or null when it cannot be one of
 * ours. Some apps send the header exactly as people typed it, and many
 * will paste only the key, so that works too.
 */
export function readKey(header: string | null): string | null {
  const [, key] = /^(?:Bearer +)?(\S+) *$/i.exec(header ?? "") ?? [];
  return key && SHAPE.test(key) ? key : null;
}

/** The same for the public API, which wants the header exactly as its documentation says. */
export function readApiKey(header: string | null): string | null {
  const [, key] = /^Bearer +(\S+) *$/i.exec(header ?? "") ?? [];
  return key && API_SHAPE.test(key) ? key : null;
}
