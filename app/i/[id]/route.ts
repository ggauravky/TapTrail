import { reportError } from "@/lib/errors";
import { imageHtml } from "@/lib/images/page";
import { openImage } from "@/lib/images/view";
import { visitorPage } from "@/lib/links/visitor-page";
import { flooding, slowDown } from "@/lib/security/flood";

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
export async function GET({ headers }: Request, { params }: RouteContext<"/i/[id]">) {
  if (flooding("links", headers)) return slowDown();
  const { id } = await params;
  try {
    const image = await openImage(id, headers);
    if (!("closed" in image)) return html(200, imageHtml(id, image));
    if (image.closed === "gone") {
      return html(404, visitorPage("This trail ends here", "The image was removed, or its link was turned off."));
    }
    if (image.closed === "expired") {
      return html(410, visitorPage("This link has expired", "Its owner set a date for it to stop working. Ask them for a new link."));
    }
    // Nobody is sent on: without cookies that would go in circles and use up clicks.
    const text = image.password
      ? "This picture has a password. Open its short link and enter it there. If you just did, allow cookies for this site and try again."
      : "This picture opens a limited number of times. Open its short link to use one visit. If you just did, allow cookies for this site and try again.";
    return html(403, visitorPage("Open the short link", text, { href: `/${image.code}`, label: "Go to the short link" }));
  } catch (error) {
    await reportError("Image page", error);
    return html(503, visitorPage("That did not work", "TapTrail could not open this image. Try again in a moment."));
  }
}
