import { findPage } from "@/lib/bio/find";
import { reportError } from "@/lib/errors";
import { fetchImage } from "@/lib/images/cloudinary";
import { imageReply } from "@/lib/images/reply";
import { flooding, slowDown } from "@/lib/security/flood";

const refuse = (status: number, text: string) =>
  new Response(text, { status, headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" } });

/** The photo of a page that is online. */
export async function GET({ headers }: Request, { params }: RouteContext<"/p/[name]/photo">) {
  if (flooding("links", headers)) return slowDown();
  if (headers.get("sec-fetch-site") === "cross-site") return refuse(403, "Open the page instead");
  const { name } = await params;
  try {
    const found = await findPage(name, headers);
    const file = "page" in found && found.page.photo ? found.page.files[found.page.photo] : undefined;
    if (!file) return refuse(404, "Not found");
    const reply = imageReply(await fetchImage(file));
    // A few minutes in this one browser, so a second look at the page costs nothing.
    reply.headers.set("Cache-Control", "private, max-age=300");
    return reply;
  } catch (error) {
    await reportError("Bio photo", error);
    return refuse(503, "The image service does not answer");
  }
}
