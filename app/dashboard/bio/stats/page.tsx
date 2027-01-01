import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { LinkSkeleton } from "@/components/links-states";
import { Breakdown, ChartPanel, CountingNote, counts, RangePicker, StatStrip } from "@/components/stats";
import { buttonVariants } from "@/components/ui/button";
import { requireUserId } from "@/lib/auth";
import { bioPath } from "@/lib/bio/paths";
import { bioStats } from "@/lib/bio/stats";
import { parseRange } from "@/lib/stats/series";

export const metadata: Metadata = { title: "Clicks on your bio page" };
const PATH = "/dashboard/bio/stats";
const number = new Intl.NumberFormat("en");
const id = z.uuid().optional().catch(undefined);

async function Numbers({ searchParams }: PageProps<"/dashboard/bio/stats">) {
  const [userId, query] = await Promise.all([requireUserId(), searchParams]);
  const range = parseRange(query.days);
  const link = id.parse(query.link);
  const stats = await bioStats(userId, range, link);
  if (!stats) notFound();
  const { everywhere } = stats;
  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-muted-foreground">
            <Link href="/dashboard/bio" className="-ml-1 flex min-h-11 items-center rounded-md px-1 font-semibold outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/60 sm:min-h-8">
              Bio page
            </Link>
            <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
            {stats.title ? (
              <>
                <Link href={PATH} className="flex min-h-11 items-center rounded-md px-1 font-semibold outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/60 sm:min-h-8">Clicks</Link>
                <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
                <span className="truncate">{stats.title}</span>
              </>
            ) : (
              <span>Clicks</span>
            )}
          </nav>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-balance break-words sm:text-4xl">{stats.title ?? "Clicks on your bio page"}</h1>
          <p className="mt-2 max-w-[62ch] text-pretty text-muted-foreground">
            {number.format(stats.clicks)} {stats.clicks === 1 ? "click" : "clicks"} from {bioPath(stats.name).slice(1)} in {range} days. Only you can see this page.
          </p>
        </div>
        <RangePicker path={PATH} range={range} link={link} />
      </div>
      <ChartPanel
        stats={{ series: stats.series, clicks: stats.clicks, skipped: 0 }}
        kind="total"
        empty={{ title: "No clicks in this period", text: "Clicks on the cards of your page show up here. Share the address, or try a longer period." }}
      />
      <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
        {link ? null : (
          <Breakdown
            title="Cards"
            shares={stats.cards.map(({ id, label, clicks }) => ({ label, clicks, href: `${PATH}?days=${range}&link=${id}` }))}
            total={stats.clicks}
            none="There are no links on your page yet."
            note="Two cards with the same link share one count. Open a card for more about it."
          />
        )}
        <Breakdown title="Countries" shares={stats.countries} total={stats.clicks} />
        <Breakdown title="Devices" shares={stats.devices} total={stats.clicks} />
      </div>
      {everywhere ? (
        <section aria-labelledby="everywhere" className="space-y-4">
          <div>
            <h2 id="everywhere" className="text-xl font-semibold tracking-tight sm:text-2xl">This link everywhere</h2>
            <p className="mt-1 max-w-[62ch] text-pretty text-muted-foreground">Visitors are counted for a whole link, so these numbers also include clicks from outside your bio page.</p>
          </div>
          <StatStrip stats={counts(everywhere, range)} />
          <Breakdown title="Sources" shares={everywhere.sources} total={everywhere.clicks} />
          <Link href={`/dashboard/links/${link}`} className={buttonVariants({ variant: "outline" })}>Open {stats.code}</Link>
        </section>
      ) : null}
      <CountingNote many />
    </div>
  );
}

export default function BioStatsPage(props: PageProps<"/dashboard/bio/stats">) {
  return (
    <Suspense fallback={<LinkSkeleton />}>
      <Numbers {...props} />
    </Suspense>
  );
}
