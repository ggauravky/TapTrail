import { spaceFor } from "@/lib/teams/space";
import { getOwnLink } from "@/lib/links/queries";
import { qrPng, qrSvg } from "@/lib/qr/plain";

export async function GET(request: Request, { params }: RouteContext<"/api/links/[id]/qr">) {
  const space = await spaceFor("view");
  if (!space) return new Response("Sign in first", { status: 401 });

  const link = await getOwnLink(space.id, (await params).id);
  if (!link) return new Response("Not found", { status: 404 });

  const query = new URL(request.url).searchParams;
  const png = query.get("format") === "png";
  const body = png ? new Uint8Array(await qrPng(link.code)) : await qrSvg(link.code);

  return new Response(body, {
    headers: {
      "Content-Type": png ? "image/png" : "image/svg+xml",
      "Cache-Control": "private, no-store",
      ...(query.has("download") && {
        "Content-Disposition": `attachment; filename="taptrail-${link.code}.${png ? "png" : "svg"}"`,
      }),
    },
  });
}
