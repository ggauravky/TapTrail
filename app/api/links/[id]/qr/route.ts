import { auth } from "@clerk/nextjs/server";
import QRCode from "qrcode";
import { getOwnLink } from "@/lib/links/queries";
import { shortUrl } from "@/lib/links/short-url";
import { QR_SOURCE, taggedUrl } from "@/lib/links/source";

export async function GET(request: Request, { params }: RouteContext<"/api/links/[id]/qr">) {
  const { userId } = await auth();
  if (!userId) return new Response("Sign in first", { status: 401 });

  const link = await getOwnLink(userId, (await params).id);
  if (!link) return new Response("Not found", { status: 404 });

  const query = new URL(request.url).searchParams;
  const png = query.get("format") === "png";
  // The tag counts scans apart from clicks. Codes printed before it existed still work.
  const url = taggedUrl(shortUrl(link.code), QR_SOURCE);
  const options = { errorCorrectionLevel: "M", margin: 4 } as const;
  const body = png
    ? new Uint8Array(await QRCode.toBuffer(url, { ...options, type: "png", width: 1024 }))
    : await QRCode.toString(url, { ...options, type: "svg" });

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
