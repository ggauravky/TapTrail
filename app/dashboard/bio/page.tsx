import type { Metadata } from "next";
import { Suspense } from "react";
import { BioStart } from "@/components/bio-name";
import { EditorSkeleton, LazyEditor } from "@/components/bio-page";
import { PageHead } from "@/components/page-head";
import { requireUser } from "@/lib/auth";
import { nameIdeas } from "@/lib/bio/names";
import { getEditorPage } from "@/lib/bio/queries";
import { imagesOn } from "@/lib/images/limits";
import { appHost, shortUrl } from "@/lib/links/short-url";

export const metadata: Metadata = { title: "Bio page" };

async function Bio() {
  const user = await requireUser();
  const page = await getEditorPage(user.id);
  if (page) return <LazyEditor page={page} host={appHost()} url={shortUrl(`@${page.name}`)} images={imagesOn()} />;
  return (
    <>
      <PageHead title="Bio page" text="One address for your profiles, with your links on it. Each click counts on the link, as “Bio page”." />
      <BioStart host={appHost()} idea={nameIdeas(user.name)[0] ?? ""} />
    </>
  );
}

export default function BioPage() {
  return (
    <Suspense fallback={<EditorSkeleton />}>
      <Bio />
    </Suspense>
  );
}
