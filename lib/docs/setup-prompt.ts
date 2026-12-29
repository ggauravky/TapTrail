import { PLACEHOLDER } from "@/lib/keys/connect";

/**
 * A request that people paste into their AI agent. It must keep other servers,
 * and a real key must never reach the chat or a project file.
 */
export function setupPrompt({
  app,
  endpoint,
  source,
  steps,
  selfService = true,
}: {
  app: string;
  endpoint: string;
  source: string;
  steps: string[];
  /** False for chat apps, which cannot change their own settings. */
  selfService?: boolean;
}) {
  const rules = selfService
    ? [
        "Keep every MCP server I already have. Show me the change before you make it.",
        "Use my personal settings, never a file inside a project.",
        "Sign in with the browser. If only an API key works, write the placeholder " +
          `${PLACEHOLDER} and tell me where to put the real key myself.`,
        "Never ask me for the key in this chat, and do not read or show keys that are already saved.",
      ]
    : [
        "You cannot change these settings yourself, so tell me one step at a time and wait until I say it is done.",
        "Keep every app and connector I already have.",
        "Never ask me for a password or an API key in this chat.",
      ];
  return [
    selfService ? `Add the TapTrail MCP server to ${app} for me.` : `Help me connect TapTrail to ${app}.`,
    "",
    "Name: taptrail",
    `Address: ${endpoint}`,
    "Type: remote MCP server, Streamable HTTP",
    `Official instructions: ${source}`,
    "",
    "Steps:",
    ...steps.map((step, index) => `${index + 1}. ${step}`),
    "",
    "Rules:",
    ...rules.map((rule) => `- ${rule}`),
  ].join("\n");
}
