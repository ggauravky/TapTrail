import { currentUserId } from "@/lib/auth";
import { getKit, listStyles } from "@/lib/qr/queries";

/** The saved looks of the signed-in user, for the download of many codes at once. */
export async function GET() {
  const userId = await currentUserId();
  if (!userId) return new Response("Sign in first", { status: 401 });
  const [styles, kit] = await Promise.all([listStyles(userId), getKit(userId)]);
  return Response.json({ styles, kit }, { headers: { "Cache-Control": "private, no-store" } });
}
