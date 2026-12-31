import { env } from "@/lib/env";
import { reportError } from "@/lib/errors";
import { fetchImage } from "@/lib/images/cloudinary";
import { imageReply } from "@/lib/images/reply";
import { openImage } from "@/lib/images/view";
import { flooding, slowDown } from "@/lib/security/flood";
import { clientNetwork } from "@/lib/security/network";
import { allowed } from "@/lib/security/rate-limit";
import { visitorHash } from "@/lib/security/visitor";

const refuse = (status: number, text: string) =>
  new Response(text, { status, headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" } });

export async function GET({ headers }: Request, { params }: RouteContext<"/i/[id]/image">) {
  if (flooding("links", headers)) return slowDown();
  // Only TapTrail's own pages show it, so other sites cannot use up its traffic.
  if (headers.get("sec-fetch-site") === "cross-site") return refuse(403, "Open the link instead");
  const { id } = await params;
  try {
    const image = await openImage(id, headers);
    if ("closed" in image) {
      return image.closed === "locked" ? refuse(403, "Open the short link first") : refuse(404, "Not found");
    }
    const viewer = visitorHash(env().VISITOR_HASH_SECRET, { scope: `image:${id}`, day: "", ip: clientNetwork(headers), agent: "" });
    if (!(await allowed("image", viewer).catch(() => true))) return refuse(429, "Too many views. Try again later.");
    return imageReply(await fetchImage(image.publicId));
  } catch (error) {
    await reportError("Image view", error);
    return refuse(503, "The image service does not answer");
  }
}
