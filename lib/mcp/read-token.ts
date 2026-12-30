/**
 * The token from the header, or null when this is not one. API keys start with
 * "tt_" and have no dots, so they never come this way. "oat_" is a kind of token
 * from before Better Auth: an app that still has one must sign in again.
 */
export function readToken(header: string): string | null {
  const [, token] = /^Bearer +(oat_\S+|[\w-]+\.[\w-]+\.[\w-]+) *$/i.exec(header) ?? [];
  return token ?? null;
}
