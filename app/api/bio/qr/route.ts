import QRCode from "qrcode";
import { currentUserId } from "@/lib/auth";
import { bioPath } from "@/lib/bio/paths";
import { db } from "@/lib/db";
import { reportError } from "@/lib/errors";
import { shortUrl } from "@/lib/links/short-url";

const options = { errorCorrectionLevel: "M", margin: 4 } as const;
const COMMON = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" };
const refuse = (status: number, text: string) => new Response(text, { status, headers: COMMON });

/** The QR code of someone's own bio page. Names never run out, so a printed code keeps working. */
export async function GET(request: Request) {
  const userId = await currentUserId();
  if (!userId) return refuse(401, "Sign in first");
  const query = new URL(request.url).searchParams;
  const svg = query.get("type") === "svg";
  try {
    const page = await db().bioPage.findUnique({ where: { ownerId: userId }, select: { name: true } });
    if (!page) return refuse(404, "Choose a name for your page first");
    const address = shortUrl(bioPath(page.name).slice(1));
    const file = svg ? await QRCode.toString(address, { ...options, type: "svg" }) : new Uint8Array(await QRCode.toBuffer(address, { ...options, type: "png", width: 1024 }));
    const headers = new Headers({ ...COMMON, "Content-Type": svg ? "image/svg+xml" : "image/png" });
    if (query.has("download")) headers.set("Content-Disposition", `attachment; filename="${page.name}-qr.${svg ? "svg" : "png"}"`);
    return new Response(file, { headers });
  } catch (error) {
    await reportError("Bio page QR code", error);
    return refuse(503, "Try again in a moment");
  }
}
