import { findPage } from "@/lib/bio/find";
import { bioHtml } from "@/lib/bio/page";
import { bioPath } from "@/lib/bio/paths";
import { env } from "@/lib/env";
import { reportError } from "@/lib/errors";
import { visitorPage } from "@/lib/links/visitor-page";
import { flooding, slowDown } from "@/lib/security/flood";

const COMMON = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" };

const html = (status: number, body: string) =>
  new Response(body, { status, headers: { ...COMMON, "Content-Type": "text/html; charset=utf-8" } });

/** A bio page. Visitors open it at /@name, see `rewrites` in next.config.ts. */
export async function GET({ headers }: Request, { params }: RouteContext<"/p/[name]">) {
  if (flooding("links", headers)) return slowDown();
  const { name } = await params;
  try {
    const found = await findPage(name, headers);
    if ("limited" in found) return html(429, visitorPage("Too many tries", "Wait a minute, then open the page again."));
    if ("missing" in found) return html(404, visitorPage("This page is not here", "The name may be mistyped, or its owner took the page offline."));
    const now = "moved" in found ? found.moved : found.page.name;
    // Not for good: its owner may go back to the old name.
    if ("moved" in found || now !== name) {
      return new Response(null, { status: 302, headers: { ...COMMON, Location: bioPath(now) } });
    }
    return html(200, bioHtml(found.page, env().NEXT_PUBLIC_APP_URL));
  } catch (error) {
    await reportError("Bio page", error);
    return html(503, visitorPage("That did not work", "TapTrail could not open this page. Try again in a moment."));
  }
}
