import { findPage } from "@/lib/bio/find";
import { reportError } from "@/lib/errors";
import { flooding, slowDown } from "@/lib/security/flood";
import { shareCard } from "@/lib/share-card";

const COMMON = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" };

const refuse = (status: number, text: string) => new Response(text, { status, headers: { ...COMMON } });

/** The picture chat apps show beside a link to the page. */
export async function GET({ headers }: Request, { params }: RouteContext<"/p/[name]/card">) {
  if (flooding("links", headers)) return slowDown();
  const { name } = await params;
  try {
    const found = await findPage(name, headers);
    if (!("page" in found)) return refuse(404, "Not found");
    const { page } = found;
    const card = shareCard({ kind: `@${page.name}`, title: page.title ?? `@${page.name}` });
    return new Response(await card.arrayBuffer(), {
      headers: { ...COMMON, "Content-Type": "image/png", "Cache-Control": "public, max-age=300, s-maxage=300" },
    });
  } catch (error) {
    await reportError("Bio share image", error);
    return refuse(503, "Try again in a moment");
  }
}
