import { FileUp } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LinksSkeleton, NoLinks } from "@/components/links-states";
import { LinksBrowser } from "@/components/links-browser";
import { PageHead } from "@/components/page-head";
import { buttonVariants } from "@/components/ui/button";
import { canEdit, requireSpace } from "@/lib/teams/space";
import { campaignChoices } from "@/lib/campaigns/queries";
import { isFiltered, readView } from "@/lib/links/list";
import { linksPage } from "@/lib/links/queries";

export const metadata: Metadata = { title: "Links" };

type Props = PageProps<"/dashboard/links">;

async function AllLinks({ searchParams }: Pick<Props, "searchParams">) {
  const space = await requireSpace();
  const view = readView(await searchParams);
  const [page, campaigns] = await Promise.all([linksPage(space.id, view), campaignChoices(space.id)]);
  return page.found === 0 && !isFiltered(view) ? (
    <NoLinks space={space} />
  ) : (
    <LinksBrowser page={page} view={{ ...view, page: page.page }} campaigns={campaigns} canEdit={canEdit(space)} />
  );
}

async function UploadLink() {
  const space = await requireSpace();
  return canEdit(space) ? (
    <Link href="/dashboard/links/import" prefetch={false} className={buttonVariants({ variant: "outline" })}>
      <FileUp aria-hidden="true" /> Upload a CSV file
    </Link>
  ) : null;
}

export default function LinksPage({ searchParams }: Props) {
  return (
    <>
      <PageHead title="Links">
        <Suspense fallback={null}>
          <UploadLink />
        </Suspense>
      </PageHead>
      <Suspense fallback={<LinksSkeleton />}>
        <AllLinks searchParams={searchParams} />
      </Suspense>
    </>
  );
}
