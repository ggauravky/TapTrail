/** Small enough for the proxy and the browser: nothing here needs Better Auth or the database. */

export const COOKIE_PREFIX = "taptrail";
export const SESSION_DAYS = 30;

/** Better Auth's own cookie, with the prefix that browsers ask for on https. It proves nothing until it is checked. */
export const isSessionCookie = (name: string): boolean => /^(?:__Secure-)?taptrail\.session_token$/.test(name);

/** Says only that somebody signed in here, for the buttons on public pages. It protects nothing. */
export const HINT_COOKIE = "taptrail_signed_in";
export const saysSignedIn = (cookies: string): boolean => new RegExp(`(?:^|;\\s*)${HINT_COOKIE}=1(?:;|$)`).test(cookies);

/** Where people decide whether an AI app may use their links. */
export const ALLOW_PAGE = "/sign-in/allow";

/** The only page for blocked people. Below /sign-in, because a new top-level address could be somebody's short link. */
export const CLOSED_PAGE = "/sign-in/blocked";

/** Adding, renaming and removing passkeys, and deleting the account, need a sign-in from the last day. */
export const FRESH_MS = 86_400_000;
export const isFresh = (since: Date): boolean => Date.now() - since.getTime() < FRESH_MS;

/** Where people land after signing in, unless they were on their way to a page. */
export const START = "/dashboard/start";

/** Opens the popup for a link that was pasted on the landing page, see lib/landing/pending.ts. */
export const PENDING_PAGE = "/dashboard?new=link";

/**
 * The page to go back to, or null. Only pages of the dashboard, and never another
 * site: "//other.example" and "/\other.example" are addresses of other sites too.
 */
export function safeNext(value: unknown): string | null {
  // The characters that Better Auth accepts as well, so what passes here passes there.
  if (typeof value !== "string" || value.length > 300 || !/^\/dashboard(?:\/[\w\-./]*)?(?:\?[\w\-.+/=&%@]*)?$/.test(value)) return null;
  // Read again after dots such as "/dashboard/../" are gone.
  const url = new URL(value, "https://taptrail.invalid");
  if (!/^\/dashboard(?:\/|$)/.test(url.pathname) || url.pathname === START) return null;
  return url.pathname + url.search;
}

/** The sign-in page, with the way back. */
export function signInPath(from?: string | null): string {
  const next = safeNext(from);
  return next && next !== "/dashboard" ? `/sign-in?${new URLSearchParams({ next })}` : "/sign-in";
}
