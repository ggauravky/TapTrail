import { drawnPages, shareImage, type PublicPage } from "@/lib/pages";
import { shareCard } from "@/lib/share-card";

const nameOf = (page: PublicPage) => shareImage(page).split("/").at(-1)!;

/** All of them are drawn during the build. */
export const generateStaticParams = () => drawnPages.map((page) => ({ page: nameOf(page) }));

const kinds: Record<PublicPage["kind"], string> = { home: "", docs: "Guides", guide: "Guide", app: "Guide", blog: "Blog", legal: "About this site" };

export async function GET(_: Request, { params }: RouteContext<"/docs/share-image/[page]">) {
  const { page: name } = await params;
  const page = drawnPages.find((one) => nameOf(one) === name);
  if (!page) return new Response("Not found", { status: 404 });
  return shareCard({ kind: kinds[page.kind], title: page.title });
}
