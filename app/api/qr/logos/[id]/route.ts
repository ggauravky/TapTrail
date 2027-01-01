import { spaceFor } from "@/lib/teams/space";
import { isLinkId as isUuid } from "@/lib/links/queries";
import { getLogo } from "@/lib/qr/queries";

export async function GET(_: Request, { params }: RouteContext<"/api/qr/logos/[id]">) {
  const space = await spaceFor("view");
  if (!space) return new Response("Sign in first", { status: 401 });

  const { id } = await params;
  const logo = isUuid(id) ? await getLogo(space.id, id) : null;
  if (!logo) return new Response("Not found", { status: 404 });

  return new Response(logo.png, {
    headers: {
      "Content-Type": "image/png",
      "Content-Security-Policy": "default-src 'none'",
      // A logo never changes: a new picture gets a new id.
      "Cache-Control": "private, max-age=86400, immutable",
      Vary: "Cookie",
    },
  });
}
