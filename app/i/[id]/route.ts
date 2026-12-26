import { reportError } from "@/lib/errors";
import { imageHtml } from "@/lib/images/page";
import { openImage } from "@/lib/images/view";
import { visitorPage } from "@/lib/links/visitor-page";

const html = (status: number, body: string) =>
  new Response(body, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, noimageindex",
    },
  });

/** Where an image link leads. The visit was counted by the short link. */
export async function GET(_: Request, { params }: RouteContext<"/i/[id]">) {
  const { id } = await params;
  try {
    const image = await openImage(id);
    if (image === "gone") {
      return html(404, visitorPage("This trail ends here", "The image was removed, or its link was turned off."));
    }
    if (image === "expired") {
      return html(410, visitorPage("This link has expired", "Its owner set a date for it to stop working. Ask them for a new link."));
    }
    return html(200, imageHtml(id, image));
  } catch (error) {
    await reportError("Image page", error);
    return html(503, visitorPage("That did not work", "TapTrail could not open this image. Try again in a moment."));
  }
}
