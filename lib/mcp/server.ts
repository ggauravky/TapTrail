import "server-only";
import { createMcpHandler } from "mcp-handler";
import { reportError } from "@/lib/errors";
import type { Caller } from "@/lib/keys/caller";
import { INSTRUCTIONS } from "@/lib/mcp/instructions";
import { addTools } from "@/lib/mcp/tools";

const handler = createMcpHandler(
  addTools,
  {
    serverInfo: { name: "TapTrail", version: "1.0.0" },
    instructions: INSTRUCTIONS,
    capabilities: { tools: {} },
    // Nothing here changes while someone listens, and an open stream would cost running time.
    maxSubscriptions: 0,
    telemetry: false,
    onEvent: (event) => {
      if (event.type === "ERROR") void reportError("MCP server", event.error instanceof Error ? event.error : undefined);
    },
  },
);

/** Answers one MCP message. Tools read the account from `ctx.http.authInfo.clientId`, never from their input. */
export function answerMcp(request: Request, caller: Caller): Promise<Response> {
  // The library wants a token here. The key or token stays out, so this is only its ID.
  request.auth = { token: caller.keyId, clientId: caller.userId, scopes: [...caller.scopes] };
  return handler(request);
}
