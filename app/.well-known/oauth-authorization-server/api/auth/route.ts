import { connection } from "next/server";
import { reportError } from "@/lib/errors";
import { identity } from "@/lib/identity";
import { PUBLIC } from "@/lib/mcp/oauth";

/** Things Better Auth can do that are closed here, so no app should try them. */
const CLOSED = /^(?:introspection|userinfo|end_session|backchannel|dpop)/;

/** Tells an app how to sign people in: the addresses, and what they accept (RFC 8414). */
export async function GET(): Promise<Response> {
  await connection(); // The addresses come from settings that a build may not have.
  try {
    const page = await identity().api.getOAuthServerConfig();
    return Response.json(Object.fromEntries(Object.entries(page).filter(([name]) => !CLOSED.test(name))), { headers: PUBLIC });
  } catch (error) {
    await reportError("Sign-in server page", error);
    return Response.json({ error: "temporarily_unavailable" }, { status: 503, headers: { ...PUBLIC, "Cache-Control": "no-store" } });
  }
}

export const OPTIONS = () => new Response(null, { status: 204, headers: PUBLIC });
