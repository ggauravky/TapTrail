import {
  antigravityCommand,
  claudeSignInCommand,
  codexCommand,
  geminiCliCommand,
  grokCommand,
  isTested,
} from "@/lib/keys/connect";

export type AppInfo = {
  /** Also the last part of the address of its guide. */
  id: string;
  name: string;
  tested: boolean;
  signIn: boolean;
  key: boolean;
  /** Who can use it. Empty if there is nothing to know. */
  limit: string;
  steps: [string, string, string];
  copy: { label: string; what: string; text: (endpoint: string) => string };
  /** The maker's own instructions. */
  source: string;
};

/** The day we last read every page in `source`. */
export const APPS_CHECKED = "2026-12-30";

const address: AppInfo["copy"] = { label: "Server address", what: "Copy address", text: (endpoint) => endpoint };

const all: Omit<AppInfo, "tested">[] = [
  {
    id: "claude-code",
    name: "Claude Code",
    signIn: true,
    key: true,
    limit: "",
    steps: [
      "Run the two commands below in your terminal.",
      "Sign in to TapTrail in the browser window that opens, and allow access.",
      "Start Claude Code and type /mcp. TapTrail should be connected.",
    ],
    copy: { label: "Terminal", what: "Copy commands", text: claudeSignInCommand },
    source: "https://code.claude.com/docs/en/mcp",
  },
  {
    id: "codex",
    name: "Codex",
    signIn: true,
    key: true,
    limit: "",
    steps: [
      "Run the two commands below in your terminal.",
      "Sign in to TapTrail in the browser window that opens, and allow access.",
      "Start Codex and type /mcp. TapTrail should be in the list.",
    ],
    copy: { label: "Terminal", what: "Copy commands", text: codexCommand },
    source: "https://learn.chatgpt.com/docs/extend/mcp",
  },
  {
    id: "antigravity",
    name: "Antigravity",
    signIn: true,
    key: true,
    limit: "",
    steps: [
      "Make a key under Assistants.",
      "Put it into the command below and run it. In the Antigravity app you can sign in instead.",
      "Run agy mcp list. TapTrail should be in the list.",
    ],
    copy: { label: "Terminal", what: "Copy command", text: (endpoint) => antigravityCommand(endpoint) },
    source: "https://antigravity.google/docs/mcp",
  },
  {
    id: "gemini-app",
    name: "Gemini app",
    signIn: true,
    key: false,
    limit: "Adults in the US, with a personal Google Account and English",
    steps: [
      "On gemini.google.com open Settings, then Connected Apps.",
      "Under “Custom apps”, paste the address below and select Next. Sign in to TapTrail and allow access.",
      "Type @ in a chat and choose TapTrail.",
    ],
    copy: address,
    source: "https://support.google.com/gemini/answer/17209137",
  },
  {
    id: "claude-app",
    name: "Claude app",
    signIn: true,
    key: true,
    limit: "One custom connector on the Free plan. On Team and Enterprise an owner adds it.",
    steps: [
      "Open the connectors page, select Add, then “Add custom connector”.",
      "Paste the address below, select Continue, then Add.",
      "Select Connect, sign in to TapTrail and allow access.",
    ],
    copy: address,
    source: "https://support.claude.com/en/articles/11175166",
  },
  {
    id: "chatgpt",
    name: "ChatGPT",
    signIn: true,
    key: false,
    limit: "Web only. OpenAI’s help page names the Business, Enterprise and Edu plans.",
    steps: [
      "Open Plugins on chatgpt.com, select the plus button, then “Add custom MCP server”.",
      "Paste the address below, choose OAuth, and select “Create as a plugin”.",
      "Install the plugin, sign in to TapTrail, then type @ in a chat to choose it.",
    ],
    copy: address,
    source: "https://developers.openai.com/api/docs/guides/custom-mcp-server",
  },
  {
    id: "cursor",
    name: "Cursor",
    signIn: true,
    key: true,
    limit: "Its makers now call it Grok Build",
    steps: [
      "Run the command below in your terminal, or use mcp.json in the editor.",
      "Sign in to TapTrail when your browser opens, and allow access.",
      "Run grok mcp doctor taptrail to check the connection.",
    ],
    copy: { label: "Terminal", what: "Copy command", text: (endpoint) => grokCommand(endpoint) },
    source: "https://docs.grok.com/build/features/mcp-servers",
  },
  {
    id: "vs-code",
    name: "VS Code",
    signIn: true,
    key: true,
    limit: "Needs GitHub Copilot",
    steps: [
      "Run “Chat: Open Customizations”, open MCP Servers and select Add Server.",
      "Choose HTTP, paste the address below, and name it taptrail.",
      "Select Global, then Copilot Global. Sign in to TapTrail when it asks.",
    ],
    copy: address,
    source: "https://code.visualstudio.com/docs/agent-customization/mcp-servers",
  },
  {
    id: "gemini-cli",
    name: "Gemini CLI",
    signIn: true,
    key: true,
    limit: "Paid API keys and Code Assist licences for companies only, since June 18, 2026",
    steps: [
      "Run the command below in your terminal.",
      "Start Gemini CLI and type /mcp auth taptrail. Sign in to TapTrail and allow access.",
      "Run gemini mcp list. TapTrail should be in the list.",
    ],
    copy: { label: "Terminal", what: "Copy command", text: (endpoint) => geminiCliCommand(endpoint) },
    source: "https://github.com/google-gemini/gemini-cli/blob/main/docs/tools/mcp-server.md",
  },
];

export const apps: AppInfo[] = all.map((app) => ({ ...app, tested: isTested(app.name) }));

export function appInfo(id: string): AppInfo {
  const app = apps.find((one) => one.id === id);
  if (!app) throw new Error(`Unknown app: ${id}`);
  return app;
}
