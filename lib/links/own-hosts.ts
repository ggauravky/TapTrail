/** Every address TapTrail answers on, so a link can never lead back to one. */
export function ownHosts(appUrl: string, settings: Record<string, string | undefined> = process.env): string[] {
  return [
    new URL(appUrl).hostname,
    settings.VERCEL_PROJECT_PRODUCTION_URL,
    settings.VERCEL_BRANCH_URL,
    settings.VERCEL_URL,
  ].filter((host): host is string => Boolean(host));
}
