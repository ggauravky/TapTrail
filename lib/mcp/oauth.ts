import "server-only";
import { appUrl } from "@/lib/app-url";
import { SCOPES } from "@/lib/mcp/scopes";

/**
 * The addresses that signing in from an app depends on. All of them come from
 * NEXT_PUBLIC_APP_URL, so a new domain needs one change, and every app signs in again.
 */

const site = () => {
  const url = appUrl();
  if (!url) throw new Error("NEXT_PUBLIC_APP_URL is missing");
  return new URL(url).origin;
};

/** The one address that a token must be made for. */
export const resourceUrl = () => `${site()}/api/mcp`;

/** Who signs the tokens: Better Auth, on this site. */
export const issuer = () => `${site()}/api/auth`;

/** Tells an app where to send people to sign in (RFC 9728). */
export const resourceMetadata = () => ({
  resource: resourceUrl(),
  authorization_servers: [issuer()],
  scopes_supported: SCOPES,
  bearer_methods_supported: ["header"],
  resource_name: "TapTrail",
  resource_documentation: `${site()}/docs/mcp`,
});

type Problem = "invalid_token" | "insufficient_scope";

/** The header of a refusal, with which an app finds the way to sign in. */
export function challenge(problem?: Problem): string {
  const parts = [
    ...(problem ? [`error="${problem}"`] : []),
    `scope="${SCOPES.join(" ")}"`,
    `resource_metadata="${site()}/.well-known/oauth-protected-resource/api/mcp"`,
  ];
  return `Bearer realm="TapTrail", ${parts.join(", ")}`;
}

/** For the addresses that apps in a browser call themselves. They never read cookies. */
export const OPEN = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, content-type, mcp-protocol-version",
  "Access-Control-Max-Age": "3600",
  "X-Robots-Tag": "noindex",
  "Cache-Control": "no-store",
};

/** Pages for programs: any website may read them, and they rarely change. */
export const PUBLIC = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "*",
  "X-Robots-Tag": "noindex",
  "Cache-Control": "public, max-age=300, s-maxage=3600",
};
