import type { ToolName } from "@/lib/mcp/tool-names";

/**
 * What an app that signs in can ask for. An API key may do both.
 */
export const SCOPES = ["links:read", "links:write"] as const;
export type Scope = (typeof SCOPES)[number];

export const isScope = (value: string): value is Scope => (SCOPES as readonly string[]).includes(value);

/** Lets an app renew its token, so people do not have to sign in again every hour. */
export const STAY = "offline_access";

/** Everything our sign-in server gives out, and nothing else. */
export const GRANTS = [...SCOPES, STAY] as const;

/** The permission each tool needs. A new tool does not compile without one. */
export const needs: Record<ToolName, Scope> = {
  shorten_link: "links:write",
  find_links: "links:read",
  list_links: "links:read",
  get_link_stats: "links:read",
  get_qr_code: "links:read",
  turn_link_off: "links:write",
  turn_link_on: "links:write",
};
