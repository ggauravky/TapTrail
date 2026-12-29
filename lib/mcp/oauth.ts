import "server-only";
import { appUrl } from "@/lib/app-url";
import { SCOPES } from "@/lib/mcp/scopes";

/**
 * The addresses that sign-in depends on. All of them come from the two settings
 * that change with a new domain: NEXT_PUBLIC_APP_URL and Clerk's publishable key.
 */

const site = () => {
  const url = appUrl();
  if (!url) throw new Error("NEXT_PUBLIC_APP_URL is missing");
  return new URL(url).origin;
};

/** The one address that a token must be made for. */
export const resourceUrl = () => `${site()}/api/mcp`;

/** Clerk, who signs people in and signs the tokens. Its address is inside the publishable key. */
export function issuer(key = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY): string {
  const [, host] = /^(.+)\$$/.exec(atob(key?.split("_")[2] ?? "")) ?? [];
  if (!host) throw new Error("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY is missing or wrong");
  return `https://${host}`;
}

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

/** Pages for programs: any website may read them, and they rarely change. */
export const PUBLIC = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "*",
  "X-Robots-Tag": "noindex",
  "Cache-Control": "public, max-age=300, s-maxage=3600",
};
