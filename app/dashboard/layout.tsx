import { Suspense } from "react";
import { LinkList } from "@/components/link-list";
import { ListSkeleton } from "@/components/links-states";
import { SiteHeader } from "@/components/site-header";
import { requireUserId } from "@/lib/auth";
import { LIST_LIMIT, listLinks } from "@/lib/links/queries";

async function Links() {
  const links = await listLinks(await requireUserId());
  return (
    <LinkList
      truncated={links.length === LIST_LIMIT}
      links={links.map((link) => ({
        id: link.id,
        code: link.code,
        destination: link.destination,
        active: !link.disabledAt,
        clicks: link.totalClicks,
      }))}
    />
  );
}

export default function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  return (
    <>
      <div className="border-b">
        <SiteHeader home="/dashboard" />
      </div>
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-5 sm:px-8 lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-10">
        <Suspense fallback={<ListSkeleton />}>
          <Links />
        </Suspense>
        <main id="main" className="order-1 min-w-0 lg:order-2">
          {children}
        </main>
      </div>
    </>
  );
}
