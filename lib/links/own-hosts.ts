/**
 * Addresses TapTrail had before. Shared links and printed QR codes still use
 * them, and Vercel stops naming them in its settings once there is a new domain.
 */
const FORMER_HOSTS = ["usetaptrail.vercel.app"];

/** Is this one of our public addresses, now or in the past? */
export function isOwnHost(hostname: string, appUrl: string): boolean {
  return hostname === new URL(appUrl).hostname || FORMER_HOSTS.includes(hostname);
}

/** Every address TapTrail answers on, so a link can never lead back to one. */
export function ownHosts(appUrl: string, settings: Record<string, string | undefined> = process.env): string[] {
  return [
    new URL(appUrl).hostname,
    settings.VERCEL_PROJECT_PRODUCTION_URL,
    settings.VERCEL_BRANCH_URL,
    settings.VERCEL_URL,
    ...FORMER_HOSTS,
  ].filter((host): host is string => Boolean(host));
}

/**
 * The same page on the current address, for someone who opens a page on a former
 * one: sign-in only works on the current address. Short links are never moved.
 */
export function movedPage(host: string, url: { pathname: string; search: string }, appUrl: string): URL | null {
  const app = new URL(appUrl);
  if (host === app.host || !FORMER_HOSTS.includes(host)) return null;
  if (/^\/(?:api|__clerk)(?:\/|$)/.test(url.pathname)) return null;
  // Set part by part: a path such as "//other.example" would be read as a new host.
  app.pathname = url.pathname;
  app.search = url.search;
  return app;
}
