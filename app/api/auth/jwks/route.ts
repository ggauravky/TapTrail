import { identity } from "@/lib/identity";
import { PUBLIC } from "@/lib/mcp/oauth";

/** The public keys that tokens are checked with. */
export async function GET(): Promise<Response> {
  return Response.json(await identity().api.getJwks(), { headers: { ...PUBLIC, "Cache-Control": "public, max-age=300" } });
}

export const OPTIONS = () => new Response(null, { status: 204, headers: PUBLIC });
