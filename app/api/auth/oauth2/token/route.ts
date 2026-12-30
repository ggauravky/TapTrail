import { OPEN } from "@/lib/mcp/oauth";
import { forApps } from "@/lib/mcp/sign-in-server";

/** An app gets its token, or renews it. */
export const POST = (request: Request) => forApps(request, "token");

export const OPTIONS = () => new Response(null, { status: 204, headers: OPEN });
