import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { NewCampaign } from "@/components/campaign-forms";
import { ExportButton } from "@/components/export-button";
import { LinksSkeleton } from "@/components/links-states";
import { MessagePanel } from "@/components/message-panel";
import { PageHead } from "@/components/page-head";
import { RangePicker } from "@/components/stats";
import { compareCampaigns } from "@/lib/campaigns/queries";
import { parseRange } from "@/lib/stats/series";
import { canEdit, requireSpace } from "@/lib/teams/space";

export const metadata: Metadata = { title: "Campaigns" };

type Props = PageProps<"/dashboard/campaigns">;
const number = new Intl.NumberFormat("en");

async function Period({ searchParams }: Pick<Props, "searchParams">) {
  return <RangePicker path="/dashboard/campaigns" range={parseRange((await searchParams).days)} />;
}

async function New() {
  return canEdit(await requireSpace()) ? <NewCampaign /> : null;
}

async function Compare({ searchParams }: Pick<Props, "searchParams">) {
  const space = await requireSpace();
  const range = parseRange((await searchParams).days);
  const campaigns = await compareCampaigns(space.id, range);
  if (campaigns.length === 0) {
    return (
      <MessagePanel
        heading="h2"
        title="Group links that belong together"
        text="Put the links and QR codes of one event, product or poster run in a campaign, then see which campaign brought the most people."
      >
        {canEdit(space) ? <NewCampaign label="Create a campaign" /> : null}
      </MessagePanel>
    );
  }
  const most = Math.max(1, ...campaigns.map(({ clicks }) => clicks));
  const head = "px-4 py-3 text-sm font-semibold text-muted-foreground sm:px-5";
  return (
    <>
      <div className="overflow-hidden rounded-xl border bg-card shadow-card">
        <table className="w-full table-fixed text-left">
          <caption className="sr-only">Campaigns in the last {range} days, most clicks first</caption>
          <thead className="border-b">
            <tr>
              <th scope="col" className={head}>Campaign</th>
              <th scope="col" className={`${head} hidden w-24 text-right sm:table-cell`}>Links</th>
              <th scope="col" className={`${head} w-24 text-right sm:w-28`}>Clicks</th>
              <th scope="col" className={`${head} hidden w-28 text-right sm:table-cell`}>Visitors</th>
              <th scope="col" className={`${head} hidden w-44 lg:table-cell`}>Most clicks from</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {campaigns.map((campaign) => (
              <tr key={campaign.id} className="relative transition-colors duration-150 hover:bg-muted/50">
                <th scope="row" className="px-4 py-3 font-normal sm:px-5">
                  <Link
                    href={`/dashboard/campaigns/${campaign.id}?days=${range}`}
                    className="block truncate rounded-sm text-[1.0625rem] font-semibold outline-none after:absolute after:inset-0 focus-visible:after:rounded-lg focus-visible:after:ring-3 focus-visible:after:ring-ring/60 focus-visible:after:ring-inset"
                  >
                    {campaign.name}
                  </Link>
                  {campaign.note ? <span className="block truncate text-muted-foreground">{campaign.note}</span> : null}
                  <span className="block text-sm text-muted-foreground sm:hidden">
                    {number.format(campaign.links)} {campaign.links === 1 ? "link" : "links"}, {number.format(campaign.visitors)} {campaign.visitors === 1 ? "visitor" : "visitors"}
                  </span>
                  <span aria-hidden="true" className="mt-2 block h-1.5 overflow-hidden rounded-full bg-muted">
                    <span className="block h-full rounded-full bg-trail" style={{ width: `${(campaign.clicks / most) * 100}%` }} />
                  </span>
                </th>
                <td className="hidden px-5 py-3 text-right tabular-nums sm:table-cell">{number.format(campaign.links)}</td>
                <td className="px-4 py-3 text-right font-semibold tabular-nums sm:px-5">{number.format(campaign.clicks)}</td>
                <td className="hidden px-5 py-3 text-right tabular-nums sm:table-cell">{number.format(campaign.visitors)}</td>
                <td className="hidden truncate px-5 py-3 text-muted-foreground lg:table-cell">{campaign.source ?? "No clicks yet"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-4 max-w-[75ch] text-sm text-pretty text-muted-foreground">
        A campaign counts every click of its links in this period, also clicks from before a link joined. Visitors are counted per link and day and then added up, so someone who opens two links counts twice.
      </p>
    </>
  );
}

export default function CampaignsPage({ searchParams }: Props) {
  return (
    <>
      <PageHead title="Campaigns" text="Compare groups of links.">
        <Suspense fallback={<RangePicker path="/dashboard/campaigns" />}>
          <Period searchParams={searchParams} />
        </Suspense>
        <ExportButton name="All campaigns" kinds={["campaigns"]} />
        <Suspense>
          <New />
        </Suspense>
      </PageHead>
      <Suspense fallback={<LinksSkeleton />}>
        <Compare searchParams={searchParams} />
      </Suspense>
    </>
  );
}
