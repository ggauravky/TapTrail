import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Empty, LinkRow, ListSkeleton, NextPage, one, PageTitle, rowList, SearchBar, Tabs } from "@/components/admin";
import { requireAdmin } from "@/lib/admin/access";
import { isUserId } from "@/lib/admin/people";
import { searchLinks } from "@/lib/admin/queries";

export const metadata: Metadata = { title: "Links" };
const path = "/admin/links";

async function Links({ searchParams }: Pick<PageProps<"/admin/links">, "searchParams">) {
  await requireAdmin();
  const params = await searchParams;
  const q = one(params.q);
  const wanted = one(params.show);
  const show = wanted === "blocked" || wanted === "deleted" ? wanted : "";
  const owner = isUserId(one(params.owner)) ? one(params.owner) : "";
  const { links, next } = await searchLinks(q, show || "all", owner, one(params.before));

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBar path={path} label="Search links" placeholder="Search by name, address or owner’s email" query={q} keep={{ show, owner }} />
        <Tabs label="Show" path={path} params={{ q, owner }} name="show" current={show} options={[["", "All"], ["blocked", "Disabled"], ["deleted", "Deleted"]]} />
      </div>
      {owner ? (
        <p className="mb-4 text-muted-foreground">
          Only links from one user.{" "}
          <Link href={path} className="font-semibold text-foreground underline underline-offset-4">
            Show everyone’s
          </Link>
        </p>
      ) : null}
      {links.length === 0 ? (
        <Empty title="No links found">{q ? "Try part of the name or of the address it leads to." : null}</Empty>
      ) : (
        <ul className={rowList}>
          {links.map((link) => (
            <LinkRow key={link.id} link={link} />
          ))}
        </ul>
      )}
      {next ? <NextPage path={path} params={{ q, show, owner, before: next }} label="Older links" /> : null}
    </>
  );
}

export default function LinksPage({ searchParams }: PageProps<"/admin/links">) {
  return (
    <>
      <PageTitle title="Links">
        Addresses are shown as text, because they may be unsafe to open.
      </PageTitle>
      <Suspense fallback={<ListSkeleton />}>
        <Links searchParams={searchParams} />
      </Suspense>
    </>
  );
}
