import BitlyPage from "../bitly-alternative/page";
import PrintedPage from "../change-qr-code-link/page";
import ClicksPage from "../how-clicks-are-counted/page";
import AntigravityPage from "../mcp/antigravity/page";
import ChatGptPage from "../mcp/chatgpt/page";
import ClaudeAppPage from "../mcp/claude-app/page";
import ClaudeCodePage from "../mcp/claude-code/page";
import CodexPage from "../mcp/codex/page";
import CursorPage from "../mcp/cursor/page";
import GeminiAppPage from "../mcp/gemini-app/page";
import GeminiCliPage from "../mcp/gemini-cli/page";
import OtherAppsPage from "../mcp/other-apps/page";
import McpPage from "../mcp/page";
import VsCodePage from "../mcp/vs-code/page";
import LocksPage from "../password-and-expiring-links/page";
import PromptsPage from "../prompts/page";
import ScansPage from "../track-qr-code-scans/page";
import { readPage } from "@/lib/docs/read-page";

/** A test fails if a guide is missing here. */
const guides = [
  McpPage,
  PromptsPage,
  ClaudeCodePage,
  CodexPage,
  AntigravityPage,
  GeminiAppPage,
  ClaudeAppPage,
  ChatGptPage,
  CursorPage,
  VsCodePage,
  GeminiCliPage,
  OtherAppsPage,
  PrintedPage,
  ScansPage,
  LocksPage,
  ClicksPage,
  BitlyPage,
];

/** All words of the guides, for the search. Made once, during the build. */
export function GET() {
  return new Response(JSON.stringify(guides.map(readPage)), {
    headers: { "Content-Type": "application/json", "X-Robots-Tag": "noindex" },
  });
}
