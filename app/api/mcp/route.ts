import { withAccount } from "@/lib/mcp/gate";
import { answerMcp } from "@/lib/mcp/server";

/** Remote MCP server for AI assistants. Next.js answers other methods with 405. */
export const maxDuration = 30;

export const POST = (request: Request) => withAccount(request, answerMcp);
