import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EditorHeader } from "@/components/editor-header";
import { DesignsSkeleton } from "@/components/links-states";
import { PosterGallery } from "@/components/poster-gallery";
import { requireSpace } from "@/lib/teams/space";
import { getOwnLink } from "@/lib/links/queries";
import { shortUrl } from "@/lib/links/short-url";
import { listPosters } from "@/lib/posters/queries";

type Props = PageProps<"/dashboard/links/[id]/qr/designs">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const link = await getOwnLink((await requireSpace()).id, (await params).id);
  return { title: link ? `Templates for ${link.code}` : "Link not found" };
}

async function Designs({ params }: Pick<Props, "params">) {
  const space = await requireSpace();
  const { id } = await params;
  const link = await getOwnLink(space.id, id);
  if (!link) notFound();
  const posters = await listPosters(space.id, 90, link.id);
  return (
    <>
      <EditorHeader id={link.id} code={link.code} title="Templates" open="designs" />
      <PosterGallery linkId={link.id} url={shortUrl(link.code)} posters={posters} />
    </>
  );
}

export default function DesignsPage({ params }: Props) {
  return (
    <Suspense fallback={<DesignsSkeleton />}>
      <Designs params={params} />
    </Suspense>
  );
}
