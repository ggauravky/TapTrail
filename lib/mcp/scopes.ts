import type { ToolName } from "@/lib/mcp/tool-names";

/**
 * What an app that signs in can ask for. Clerk shows the descriptions on its
 * consent page, so docs/assistant-sign-in.md has the same words. An API key may do both.
 */
export const SCOPES = ["links:read", "links:write"] as const;
export type Scope = (typeof SCOPES)[number];

export const isScope = (value: string): value is Scope => (SCOPES as readonly string[]).includes(value);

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
