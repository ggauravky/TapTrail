import { connection } from "next/server";
import { PUBLIC, resourceMetadata } from "@/lib/mcp/oauth";

/** Where an assistant finds out how people sign in to TapTrail. */
export async function GET(): Promise<Response> {
  await connection(); // The addresses come from settings that a build may not have.
  return Response.json(resourceMetadata(), { headers: PUBLIC });
}

export const OPTIONS = () => new Response(null, { status: 204, headers: PUBLIC });
