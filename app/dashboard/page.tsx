import type { Metadata } from "next";
import { Search } from "lucide-react";
import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";
import { DashboardSkeleton, NoLinks } from "@/components/links-states";
import { RecentLinks } from "@/components/link-rows";
import { PageHead } from "@/components/page-head";
import { Breakdown, ChartPanel, counts, StatStrip } from "@/components/stats";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { canEdit, requireSpace } from "@/lib/teams/space";
import { countBroken, countLinks, newestLinks } from "@/lib/links/queries";
import { getAllStats, getTopLinks } from "@/lib/stats/queries";

export const metadata: Metadata = { title: "Dashboard" };

const RECENT = 6;
const number = new Intl.NumberFormat("en");

async function Overview() {
  const space = await requireSpace();
  const [links, count, broken, stats, top] = await Promise.all([
    newestLinks(space.id, RECENT),
    countLinks(space.id),
    countBroken(space.id),
    getAllStats(space.id, 30),
    getTopLinks(space.id, 30),
  ]);
  if (count === 0) return <NoLinks space={space} />;

  const best = top[0];
  return (
    <div className="space-y-6">
      {broken > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-xl border border-destructive/50 bg-card px-4 py-3 sm:px-5">
          <p className="min-w-0 flex-1 basis-64 text-pretty">
            <strong className="text-destructive">
              {broken === 1 ? "1 link looks broken." : `${number.format(broken)} links look broken.`}
            </strong>{" "}
            {broken === 1 ? "The page behind it" : "The pages behind them"} failed on three different days.
          </p>
          <Link href="/dashboard/links?show=broken" className={buttonVariants({ variant: "outline" })}>
            See {broken === 1 ? "the link" : "these links"}
          </Link>
        </div>
      ) : null}
      <StatStrip
        stats={[
          ...counts(stats, 30, true),
          best
            ? { label: "Top link", value: best.label, href: best.href, note: `${number.format(best.clicks)} ${best.clicks === 1 ? "click" : "clicks"}` }
            : { label: "Top link", value: "None yet" },
        ]}
      />
      <h2 className="sr-only">Clicks</h2>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <ChartPanel
          stats={stats}
          className="h-44 lg:h-52"
          empty={{
            title: "Nobody has come this way yet",
            text: "Copy a link below and share it. Clicks show up here within seconds.",
          }}
        />
        <Breakdown
          title="Where from"
          shares={stats.referrers.slice(0, 6)}
          total={stats.clicks}
          none="The sites that send people to your links appear here."
        />
      </div>
      <section aria-labelledby="recent">
        <div className="mb-3 flex items-center justify-between gap-4">
          <h2 id="recent" className="text-2xl font-semibold tracking-tight">
            Newest links
          </h2>
          {count > RECENT ? (
            <Link href="/dashboard/links" className={buttonVariants({ variant: "ghost" })}>
              All {number.format(count)} links
            </Link>
          ) : null}
        </div>
        <Form action="/dashboard/links" role="search" className="relative mb-3">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            name="q"
            required
            maxLength={100}
            aria-label="Search all links"
            placeholder="Search all links, then press Enter"
            className="h-11 bg-card pl-10 text-base md:text-base dark:bg-card"
          />
        </Form>
        <RecentLinks links={links} canEdit={canEdit(space)} />
      </section>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <>
      <PageHead title="Dashboard" text="Last 30 days" />
      <Suspense fallback={<DashboardSkeleton />}>
        <Overview />
      </Suspense>
    </>
  );
}
