import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { DashboardSkeleton, NoLinks } from "@/components/links-states";
import { LinksBrowser } from "@/components/links-browser";
import { Breakdown, ChartPanel, StatStrip, trend } from "@/components/stats";
import { buttonVariants } from "@/components/ui/button";
import { requireUserId } from "@/lib/auth";
import { linkItems } from "@/lib/links/queries";
import { getAllStats, getTopLinks } from "@/lib/stats/queries";

export const metadata: Metadata = { title: "Dashboard" };

const RECENT = 6;
const number = new Intl.NumberFormat("en");

async function Overview() {
  const userId = await requireUserId();
  const [links, stats, top] = await Promise.all([
    linkItems(userId),
    getAllStats(userId, 30),
    getTopLinks(userId, 30),
  ]);
  if (links.length === 0) return <NoLinks />;

  const on = links.filter((link) => link.state === "on").length;
  const best = top[0];
  return (
    <div className="space-y-6">
      <StatStrip
        stats={[
          { label: "Clicks", value: number.format(stats.clicks), note: trend(stats.clicks, stats.before.clicks, 30) },
          { label: "Unique visitors", value: number.format(stats.visitors), note: trend(stats.visitors, stats.before.visitors, 30) },
          { label: "Links on", value: number.format(on), note: `${number.format(links.length)} in total` },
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
          <h2 id="recent" className="text-2xl font-bold tracking-tight">
            Newest links
          </h2>
          {links.length > RECENT ? (
            <Link href="/dashboard/links" className={buttonVariants({ variant: "ghost" })}>
              All {number.format(links.length)} links
            </Link>
          ) : null}
        </div>
        <LinksBrowser links={links} limit={RECENT} />
      </section>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <>
      <div className="mb-6 flex flex-wrap items-baseline gap-x-3">
        <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground">Last 30 days</p>
      </div>
      <Suspense fallback={<DashboardSkeleton />}>
        <Overview />
      </Suspense>
    </>
  );
}
