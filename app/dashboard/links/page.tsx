import type { Metadata } from "next";
import { Suspense } from "react";
import { LinksSkeleton, NoLinks } from "@/components/links-states";
import { LinksBrowser } from "@/components/links-browser";
import { requireUserId } from "@/lib/auth";
import { LIST_LIMIT, linkItems } from "@/lib/links/queries";

export const metadata: Metadata = { title: "Links" };

async function AllLinks() {
  const links = await linkItems(await requireUserId());
  return links.length === 0 ? (
    <NoLinks />
  ) : (
    <LinksBrowser links={links} filters truncated={links.length === LIST_LIMIT} />
  );
}

export default function LinksPage() {
  return (
    <>
      <h1 className="mb-6 text-3xl font-semibold tracking-tight">Links</h1>
      <Suspense fallback={<LinksSkeleton />}>
        <AllLinks />
      </Suspense>
    </>
  );
}
