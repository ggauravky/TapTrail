/**
 * Clerk renews a session token that ran out (they last a minute) only while a whole
 * page loads. When the router asks for a page in the background, Clerk just says
 * "signed out". The dashboard then sends the person to the sign-in page, where Clerk's
 * script knows the session and sends them back, again and again.
 */

/** Where every loop ends: a page that Clerk does not touch. */
export const problemPath = "/sign-in/problem";

type Headers = Pick<globalThis.Headers, "get">;

/** The router, a prefetch or a script asks, not the browser opening a page. */
export function inBackground(headers: Headers): boolean {
  const purpose = headers.get("sec-fetch-dest");
  if (purpose) return purpose !== "document" && purpose !== "iframe";
  return !headers.get("accept")?.startsWith("text/html");
}

/** Clerk keeps the time of the last sign-in in this cookie, or 0. It says nothing about who. */
export const saysSignedIn = (cookies: string): boolean => /(?:^|;\s*)__client_uat(?:_[^=;]+)?=[1-9]/.test(cookies);

/**
 * Clerk counts its redirects in a cookie and gives up after three, but the cookie
 * lives for 2 seconds. On a slow connection each round takes longer, so it never got
 * past one. Half a minute is enough for three slow rounds.
 */
export const keepCount = (cookie: string): string =>
  cookie.startsWith("__clerk_redirect_count=") ? cookie.replace(/Max-Age=\d+/i, "Max-Age=30") : cookie;

const WINDOW = 30_000;
const MOST = 4;

/** The visits to the sign-in page that still count, with this one, and whether they are too many. */
export function visitSignIn(earlier: string | null, now: number): { visits: string; looping: boolean } {
  const recent = (earlier ?? "").split(",").map(Number).filter((at) => at > now - WINDOW && at <= now);
  const visits = [...recent, now].slice(-MOST);
  return { visits: visits.join(","), looping: visits.length >= MOST };
}
