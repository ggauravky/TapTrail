import { randomInt } from "node:crypto";

const BASE62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const CODE_LENGTH = 7;

/** Names the app uses now, may use later, or that would mislead visitors. */
export const RESERVED = new Set(
  `about abuse account accounts admin administrator analytics api app apps assets assistants
  auth billing blog cdn clerk contact dashboard demo dev docs domain domains
  download edit embed error export faq favicon feedback files help home host
  image images import index info invite legal link links login logout mail
  manifest mcp me new news not-found null oauth pricing privacy profile public qr
  redirect register report robots root search secure security settings
  share sign-in sign-out sign-up signin signout signup sitemap sso staging
  static stats status support system taptrail team teams terms test trpc
  undefined update upgrade user users verify webhook webhooks well-known www`.split(/\s+/),
);

export function randomCode(): string {
  let code = "";
  for (let i = 0; i < CODE_LENGTH; i++) code += BASE62[randomInt(BASE62.length)];
  return code;
}

/** For next.config.ts: every address that can be a short link, and no page of our own. */
export const SHORT_LINK_PATHS = `/:code((?!(?:${[...RESERVED].join("|")})$)[A-Za-z0-9-]+)`;

export function isReserved(code: string): boolean {
  return RESERVED.has(code.toLowerCase());
}

/** Cheap check before any lookup: could this path be a short link at all? */
export function isCodeShape(code: string): boolean {
  return /^[A-Za-z0-9](?:[A-Za-z0-9-]{1,48}[A-Za-z0-9])$/.test(code);
}

export type Checked = { ok: true; value: string } | { ok: false; error: string };

export function checkAlias(input: string): Checked {
  const value = input.trim().toLowerCase();
  if (value.length < 3 || value.length > 50) {
    return { ok: false, error: "Use between 3 and 50 characters." };
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) {
    return { ok: false, error: "Use letters, numbers and single hyphens between them." };
  }
  if (isReserved(value)) {
    return { ok: false, error: "TapTrail keeps this name for itself. Choose another." };
  }
  return { ok: true, value };
}
