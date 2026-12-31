import { OPEN } from "@/lib/mcp/oauth";
import { forApps } from "@/lib/mcp/sign-in-server";

/** An app introduces itself (RFC 7591). It can do nothing until a person allows it. */
export const POST = (request: Request) => forApps(request, "register");

export const OPTIONS = () => new Response(null, { status: 204, headers: OPEN });
