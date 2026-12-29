import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Empty, ListSkeleton, PageTitle, rowList } from "@/components/admin";
import { DomainForm, UnblockDomain } from "@/components/admin-controls";
import { LocalTime } from "@/components/local-time";
import { buttonVariants } from "@/components/ui/button";
import { requireAdmin } from "@/lib/admin/access";
import { listBlockedDomains } from "@/lib/admin/queries";

export const metadata: Metadata = { title: "Blocked domains" };

async function Domains() {
  await requireAdmin();
  const domains = await listBlockedDomains();
  return (
    <div className="space-y-8">
      <DomainForm />
      {domains.length === 0 ? (
        <Empty title="No blocked domains">Every address can be shortened.</Empty>
      ) : (
        <ul className={rowList}>
          {domains.map(({ domain, createdAt }) => (
            <li key={domain} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:px-5">
              <div className="min-w-0 flex-1">
                <p className="text-[1.0625rem] font-semibold break-all">{domain}</p>
                <p className="text-sm text-muted-foreground">
                  Blocked <LocalTime iso={createdAt.toISOString()} />
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                <Link href={`/admin/links?q=${encodeURIComponent(domain)}`} className={buttonVariants({ variant: "ghost" })}>
                  Find links
                </Link>
                <UnblockDomain domain={domain} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function DomainsPage() {
  return (
    <>
      <PageTitle title="Blocked domains">
        Links that already lead to a blocked domain keep working until you disable them.
      </PageTitle>
      <Suspense fallback={<ListSkeleton />}>
        <Domains />
      </Suspense>
    </>
  );
}
