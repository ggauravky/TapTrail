import { spaceFor } from "@/lib/teams/space";
import { getKit, listStyles } from "@/lib/qr/queries";

/** The saved looks of the signed-in user, for the download of many codes at once. */
export async function GET() {
  const space = await spaceFor("view");
  if (!space) return new Response("Sign in first", { status: 401 });
  const [styles, kit] = await Promise.all([listStyles(space.id), getKit(space.id)]);
  return Response.json({ styles, kit }, { headers: { "Cache-Control": "private, no-store" } });
}
