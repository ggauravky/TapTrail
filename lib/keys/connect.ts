/** What someone types to connect an app. Used by the landing page, the guide and the Assistants page. */
export const PLACEHOLDER = "YOUR_KEY";

export const commandFor = (endpoint: string, key: string = PLACEHOLDER) =>
  `claude mcp add --transport http --scope user taptrail ${endpoint} --header "Authorization: Bearer ${key}"`;

/** The apps with their own steps on the landing page. */
export const GUIDE_APPS = ["Claude Code", "Codex", "Antigravity", "Gemini app"] as const;

/**
 * The apps that signed in through Better Auth and then made a link for real. No other
 * app may be called tested. Add a name only after the test in docs/assistant-sign-in.md.
 */
export const TESTED_APPS: readonly (typeof GUIDE_APPS)[number][] = [];

/** From learn.chatgpt.com/docs/extend/mcp, read on 30 December 2026. */
export const codexCommand = (endpoint: string) => `codex mcp add taptrail --url ${endpoint}\ncodex mcp login taptrail`;

/** From antigravity.google/docs/mcp, read on 30 December 2026. */
export const antigravityCommand = (endpoint: string, key: string = PLACEHOLDER) =>
  `agy mcp add --type http -H "Authorization: Bearer ${key}" taptrail ${endpoint}`;

export const isTested = (name: string) => (TESTED_APPS as readonly string[]).includes(name);

// The official pages behind the texts below were read on 30 December 2026.

/** code.claude.com/docs/en/mcp */
export const claudeSignInCommand = (endpoint: string) =>
  `claude mcp add --transport http --scope user taptrail ${endpoint}\nclaude mcp login taptrail`;

/** docs.grok.com/build/features/mcp-servers */
export const grokCommand = (endpoint: string, key?: string) =>
  `grok mcp add --transport http taptrail ${endpoint}${key ? ` --header "Authorization: Bearer ${key}"` : ""}`;

/** github.com/google-gemini/gemini-cli, docs/tools/mcp-server.md */
export const geminiCliCommand = (endpoint: string, key?: string) =>
  `gemini mcp add --scope user --transport http${key ? ` --header "Authorization: Bearer ${key}"` : ""} taptrail ${endpoint}`;

/** Where people keep their key, so that no settings file holds it. */
export const KEY_VARIABLE = "TAPTRAIL_KEY";

const json = (server: object) => JSON.stringify({ mcpServers: { taptrail: server } }, null, 2);

/** learn.chatgpt.com/docs/extend/mcp */
export const codexConfig = (endpoint: string) =>
  `[mcp_servers.taptrail]\nurl = "${endpoint}"\nbearer_token_env_var = "${KEY_VARIABLE}"`;

/** antigravity.google/docs/mcp */
export const antigravityConfig = (endpoint: string) =>
  json({ serverUrl: endpoint, headers: { Authorization: `Bearer ${PLACEHOLDER}` } });

/** docs.grok.com/build/agents-window/mcp */
export const cursorConfig = (endpoint: string, withKey: boolean) =>
  json({ url: endpoint, ...(withKey && { headers: { Authorization: `Bearer \${env:${KEY_VARIABLE}}` } }) });

/** code.visualstudio.com/docs/agents/reference/mcp-configuration */
export const copilotConfig = (endpoint: string, withKey: boolean) =>
  json({
    type: "http",
    url: endpoint,
    ...(withKey && { headers: { Authorization: `Bearer \${${KEY_VARIABLE}}` } }),
    tools: ["*"],
  });
