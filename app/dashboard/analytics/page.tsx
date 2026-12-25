import type { Metadata } from "next";
import { Suspense } from "react";
import { ExportButton } from "@/components/export-button";
import { NoLinks, StatsSkeleton } from "@/components/links-states";
import { Breakdown, busiest, ChartPanel, CountingNote, RangePicker, StatStrip, trend } from "@/components/stats";
import { requireUserId } from "@/lib/auth";
import { linkItems } from "@/lib/links/queries";
import { getAllStats, getTopLinks } from "@/lib/stats/queries";
import { parseRange } from "@/lib/stats/series";

export const metadata: Metadata = { title: "Analytics" };

type Props = PageProps<"/dashboard/analytics">;
const number = new Intl.NumberFormat("en");

async function Period({ searchParams }: Pick<Props, "searchParams">) {
  return <RangePicker path="/dashboard/analytics" range={parseRange((await searchParams).days)} />;
}

async function Analytics({ searchParams }: Pick<Props, "searchParams">) {
  const userId = await requireUserId();
  const range = parseRange((await searchParams).days);
  const [links, stats, top] = await Promise.all([
    linkItems(userId),
    getAllStats(userId, range),
    getTopLinks(userId, range),
  ]);
  if (links.length === 0) return <NoLinks />;

  return (
    <div className="space-y-4 sm:space-y-6">
      <StatStrip
        stats={[
          { label: "Clicks", value: number.format(stats.clicks), note: trend(stats.clicks, stats.before.clicks, range) },
          { label: "Unique visitors", value: number.format(stats.visitors), note: trend(stats.visitors, stats.before.visitors, range) },
          busiest(stats),
          { label: "Links clicked", value: number.format(stats.linksClicked), note: `of ${number.format(links.length)}` },
        ]}
      />
      <ChartPanel
        stats={stats}
        empty={{
          title: `No clicks in the last ${range} days`,
          text: "Share a link or choose a longer period.",
        }}
      />
      <h2 className="sr-only">What was clicked, and by whom</h2>
      <div className="grid gap-4 sm:gap-6 md:grid-cols-2 md:[&>:first-child]:col-span-2">
        <Breakdown title="Top links" shares={top} total={stats.clicks} />
        <Breakdown title="Where from" shares={stats.referrers} total={stats.clicks} />
        <Breakdown title="Sources" shares={stats.sources} total={stats.clicks} />
        <Breakdown title="Countries" shares={stats.countries} total={stats.clicks} />
        <Breakdown title="Devices" shares={stats.devices} total={stats.clicks} />
        <Breakdown title="Browsers" shares={stats.browsers} total={stats.clicks} />
        <Breakdown title="Operating systems" shares={stats.systems} total={stats.clicks} />
      </div>
      <CountingNote many />
    </div>
  );
}

export default function AnalyticsPage({ searchParams }: Props) {
  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold tracking-tight">Analytics</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Suspense>
            <Period searchParams={searchParams} />
          </Suspense>
          <ExportButton name="All links" />
        </div>
      </div>
      <Suspense fallback={<StatsSkeleton />}>
        <Analytics searchParams={searchParams} />
      </Suspense>
    </>
  );
}
