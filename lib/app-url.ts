/**
 * The one place that knows the site's own address. It comes from
 * NEXT_PUBLIC_APP_URL, so a new domain is one change in Vercel and a new build.
 * A preview answers on its own address, so its links must use that one.
 */
export function appUrl(): string | undefined {
  const host = process.env.VERCEL_BRANCH_URL ?? process.env.VERCEL_URL;
  return process.env.VERCEL_ENV === "preview" && host
    ? `https://${host}`
    : process.env.NEXT_PUBLIC_APP_URL;
}

/** For pages built without settings, such as a check of a pull request. */
export const siteUrl = () => new URL(appUrl() ?? "http://localhost:3000");
