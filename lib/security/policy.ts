import { createHash } from "node:crypto";

/**
 * What a page may load, enforced by the browser. If somebody ever found a way to put
 * something into a page, it could not fetch a script from elsewhere or send data away.
 * Scripts inside the page have to stay allowed: Next.js writes them into pages that are
 * built ahead of time, where a one-time code is not possible.
 * There is no `form-action`, because a locked link leads on to any website after its form.
 */
export function pagePolicy(dev: boolean): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self' data: blob: https://*.sentry.io https://challenges.cloudflare.com${dev ? " ws:" : ""}`,
    "frame-src https://challenges.cloudflare.com",
    "worker-src 'self' blob:",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "object-src 'none'",
  ].join("; ");
}

/** Sets the theme before the first paint, on the small pages that visitors of short links see. */
export const THEME_SCRIPT =
  'try{const t=localStorage.getItem("theme");if(t==="light"||t==="dark")document.documentElement.className=t}catch{}';

/** Those pages need this one script and nothing else, so nothing else may run. */
export const VISITOR_POLICY = [
  "default-src 'none'",
  `script-src 'sha256-${createHash("sha256").update(THEME_SCRIPT).digest("base64")}'`,
  "style-src 'unsafe-inline'",
  "img-src 'self' data:",
  "frame-ancestors 'none'",
  "base-uri 'none'",
].join("; ");
