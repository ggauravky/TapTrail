import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { count, Empty, ListSkeleton, NextPage, one, PageTitle, rowList, SearchBar, Tabs } from "@/components/admin";
import { PageControls, PageSummary } from "@/components/admin-pages";
import { requireAdmin } from "@/lib/admin/access";
import { searchPages } from "@/lib/admin/pages";
import { isUserId } from "@/lib/admin/people";

export const metadata: Metadata = { title: "Bio pages" };
const path = "/admin/pages";

async function Pages({ searchParams }: Pick<PageProps<"/admin/pages">, "searchParams">) {
  await requireAdmin();
  const params = await searchParams;
  const q = one(params.q);
  const wanted = one(params.show);
  const show = wanted === "online" || wanted === "blocked" ? wanted : "";
  const owner = isUserId(one(params.owner)) ? one(params.owner) : "";
  const { pages, next, total } = await searchPages(q, show || "all", owner, one(params.before));
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBar path={path} label="Search pages" placeholder="Search by name or owner’s email" query={q} keep={{ show, owner }} />
        <Tabs label="Show" path={path} params={{ q, owner }} name="show" current={show} options={[["", "All"], ["online", "Online"], ["blocked", "Disabled"]]} />
      </div>
      <p className="mb-4 text-muted-foreground">
        {owner ? (
          <>
            Only the page of one user.{" "}
            <Link href={path} className="font-semibold text-foreground underline underline-offset-4">Show everyone’s</Link>
          </>
        ) : (
          `${count(total, "page")} in all.`
        )}
      </p>
      {pages.length === 0 ? (
        <Empty title="No pages found" />
      ) : (
        <ul className={rowList}>
          {pages.map((page) => (
            <li key={page.id} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:gap-4 sm:px-5">
              <PageSummary page={page} />
              <div className="flex shrink-0 flex-wrap items-start gap-2 max-sm:pl-5.5">
                <PageControls page={page} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {next ? <NextPage path={path} params={{ q, show, owner, before: next }} label="Older pages" /> : null}
    </>
  );
}

export default function AdminPagesPage({ searchParams }: PageProps<"/admin/pages">) {
  return (
    <>
      <PageTitle title="Bio pages">Disabling a page takes it offline. Its links go on working until you disable them too.</PageTitle>
      <Suspense fallback={<ListSkeleton />}>
        <Pages searchParams={searchParams} />
      </Suspense>
    </>
  );
}
