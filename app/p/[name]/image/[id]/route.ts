import { findPage } from "@/lib/bio/find";
import { widthIn } from "@/lib/bio/photo";
import { reportError } from "@/lib/errors";
import { fetchImage } from "@/lib/images/cloudinary";
import { imageReply } from "@/lib/images/reply";
import { flooding, slowDown } from "@/lib/security/flood";

const refuse = (status: number, text: string) =>
  new Response(text, { status, headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" } });

/** A picture on a card, the one at the top or the one behind it all, of a page that is online. Pictures the owner took off again are not found. */
export async function GET({ headers, url }: Request, { params }: RouteContext<"/p/[name]/image/[id]">) {
  if (flooding("links", headers)) return slowDown();
  if (headers.get("sec-fetch-site") === "cross-site") return refuse(403, "Open the page instead");
  const { name, id } = await params;
  try {
    const found = await findPage(name, headers);
    const shown = "page" in found && [found.page.cover, found.page.backdrop, ...found.page.cards.flatMap((card) => card.pictures ?? [card])].some((one) => one?.image === id);
    if (!shown) return refuse(404, "Not found");
    const reply = imageReply(await fetchImage(found.page.files[id], widthIn(url)));
    // As for the photo: a few minutes, in this one browser.
    reply.headers.set("Cache-Control", "private, max-age=300");
    return reply;
  } catch (error) {
    await reportError("Bio picture", error);
    return refuse(503, "The image service does not answer");
  }
}
