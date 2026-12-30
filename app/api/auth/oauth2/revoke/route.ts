import { OPEN } from "@/lib/mcp/oauth";
import { forApps } from "@/lib/mcp/sign-in-server";

/** An app gives its access back (RFC 7009). */
export const POST = (request: Request) => forApps(request, "revoke");

export const OPTIONS = () => new Response(null, { status: 204, headers: OPEN });
