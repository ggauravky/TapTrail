import { connection } from "next/server";
import { reportError } from "@/lib/errors";
import { issuer, PUBLIC } from "@/lib/mcp/oauth";

/** Clerk's own page about sign-in, for older apps that ask us instead of Clerk. */
export async function GET(): Promise<Response> {
  await connection();
  try {
    const page = await fetch(`${issuer()}/.well-known/oauth-authorization-server`, {
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (!page.ok) throw new Error(`Clerk's sign-in page: status ${page.status}`);
    return Response.json(await page.json(), { headers: PUBLIC });
  } catch (error) {
    await reportError("Sign-in server page", error);
    return Response.json({ error: "temporarily_unavailable" }, { status: 503, headers: { ...PUBLIC, "Cache-Control": "no-store" } });
  }
}

export const OPTIONS = () => new Response(null, { status: 204, headers: PUBLIC });
