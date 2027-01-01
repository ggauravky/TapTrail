import type { Metadata } from "next";
import { Suspense } from "react";
import { BioEditor } from "@/components/bio-editor";
import { BioStart } from "@/components/bio-name";
import { PageHead } from "@/components/page-head";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUserId } from "@/lib/auth";
import { getEditorPage } from "@/lib/bio/queries";
import { imagesOn } from "@/lib/images/limits";
import { appHost, shortUrl } from "@/lib/links/short-url";

export const metadata: Metadata = { title: "Bio page" };

async function Bio() {
  const page = await getEditorPage(await requireUserId());
  return page ? <BioEditor page={page} host={appHost()} url={shortUrl(`@${page.name}`)} images={imagesOn()} /> : <BioStart host={appHost()} />;
}

const Loading = () => (
  <div role="status" aria-label="Loading" className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
    <div className="space-y-6">
      <Skeleton className="h-28 rounded-xl" />
      <Skeleton className="h-80 rounded-xl" />
      <Skeleton className="h-64 rounded-xl" />
    </div>
    <Skeleton className="hidden h-152 rounded-3xl lg:block" />
  </div>
);

export default function BioPage() {
  return (
    <>
      <PageHead title="Bio page" text="One address for your profiles, with your links on it. Each click counts on the link, as “Bio page”." />
      <Suspense fallback={<Loading />}>
        <Bio />
      </Suspense>
    </>
  );
}
