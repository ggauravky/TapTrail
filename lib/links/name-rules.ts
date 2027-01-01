/** The rules for short names. They need no server, so the landing page can answer while somebody types. */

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

export function isReserved(code: string): boolean {
  return RESERVED.has(code.toLowerCase());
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

/** Shorter than the 50 the database allows, which leaves room for "-2". */
export const LONGEST = 40;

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
