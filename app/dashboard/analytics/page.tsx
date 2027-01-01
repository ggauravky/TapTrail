import type { Metadata } from "next";
import { Suspense } from "react";
import { ExportButton } from "@/components/export-button";
import { NoLinks, StatsSkeleton } from "@/components/links-states";
import { PageHead } from "@/components/page-head";
import { Breakdown, ChartPanel, CountingNote, counts, RangePicker, StatStrip } from "@/components/stats";
import { requireSpace } from "@/lib/teams/space";
import { countLinks } from "@/lib/links/queries";
import { getAllStats, getTopLinks } from "@/lib/stats/queries";
import { parseRange } from "@/lib/stats/series";

export const metadata: Metadata = { title: "Analytics" };

type Props = PageProps<"/dashboard/analytics">;
const number = new Intl.NumberFormat("en");

async function Period({ searchParams }: Pick<Props, "searchParams">) {
  return <RangePicker path="/dashboard/analytics" range={parseRange((await searchParams).days)} />;
}

async function Analytics({ searchParams }: Pick<Props, "searchParams">) {
  const space = await requireSpace();
  const range = parseRange((await searchParams).days);
  const [links, stats, top] = await Promise.all([
    countLinks(space.id),
    getAllStats(space.id, range),
    getTopLinks(space.id, range),
  ]);
  if (links === 0) return <NoLinks space={space} />;

  return (
    <div className="space-y-4 sm:space-y-6">
      <StatStrip
        stats={[
          ...counts(stats, range, true),
          { label: "Links clicked", value: number.format(stats.linksClicked), note: `of ${number.format(links)}` },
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
      <div className="grid gap-4 sm:gap-6 md:grid-cols-2 md:[&>:first-child]:col-span-2 md:[&>:last-child]:col-span-2">
        <Breakdown title="Top links" shares={top} total={stats.clicks} />
        <Breakdown title="Where from" shares={stats.referrers} total={stats.clicks} />
        <Breakdown title="Sources" shares={stats.sources} total={stats.clicks} />
        <Breakdown title="Countries" shares={stats.countries} total={stats.clicks} />
        <Breakdown title="Regions (approximate)" shares={stats.regions} total={stats.clicks} />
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
      <PageHead title="Analytics">
        <Suspense fallback={<RangePicker path="/dashboard/analytics" />}>
          <Period searchParams={searchParams} />
        </Suspense>
        <ExportButton name="All links" />
      </PageHead>
      <Suspense fallback={<StatsSkeleton />}>
        <Analytics searchParams={searchParams} />
      </Suspense>
    </>
  );
}
