/** What someone types to connect an app. Used by the landing page, the guide and the Assistants page. */
export const PLACEHOLDER = "YOUR_KEY";

export const commandFor = (endpoint: string, key: string = PLACEHOLDER) =>
  `claude mcp add --transport http --scope user taptrail ${endpoint} --header "Authorization: Bearer ${key}"`;

/** The apps that made and checked links for real. No other app may be called tested. */
export const TESTED_APPS = ["Claude Code", "Codex", "Antigravity", "Gemini app"] as const;

/** From learn.chatgpt.com/docs/extend/mcp, read on 30 December 2026. */
export const codexCommand = (endpoint: string) => `codex mcp add taptrail --url ${endpoint}\ncodex mcp login taptrail`;

/** From antigravity.google/docs/mcp, read on 30 December 2026. */
export const antigravityCommand = (endpoint: string, key: string = PLACEHOLDER) =>
  `agy mcp add --type http -H "Authorization: Bearer ${key}" taptrail ${endpoint}`;

/**
 * Public pages name only apps that were really tried. Set this to true once the
 * Claude app has been connected and has made a link, and its tab appears.
 */
export const CLAUDE_APP_TESTED: boolean = false;
