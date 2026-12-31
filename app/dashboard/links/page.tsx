import type { Metadata } from "next";
import { Suspense } from "react";
import { LinksSkeleton, NoLinks } from "@/components/links-states";
import { LinksBrowser } from "@/components/links-browser";
import { PageHead } from "@/components/page-head";
import { requireUserId } from "@/lib/auth";
import { isFiltered, readView } from "@/lib/links/list";
import { linksPage } from "@/lib/links/queries";

export const metadata: Metadata = { title: "Links" };

type Props = PageProps<"/dashboard/links">;

async function AllLinks({ searchParams }: Pick<Props, "searchParams">) {
  const userId = await requireUserId();
  const view = readView(await searchParams);
  const page = await linksPage(userId, view);
  return page.found === 0 && !isFiltered(view) ? (
    <NoLinks />
  ) : (
    <LinksBrowser page={page} view={{ ...view, page: page.page }} />
  );
}

export default function LinksPage({ searchParams }: Props) {
  return (
    <>
      <PageHead title="Links" />
      <Suspense fallback={<LinksSkeleton />}>
        <AllLinks searchParams={searchParams} />
      </Suspense>
    </>
  );
}
