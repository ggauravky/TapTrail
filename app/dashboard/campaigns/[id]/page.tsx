import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AddLinks, CampaignTools } from "@/components/campaign-forms";
import { ExportButton } from "@/components/export-button";
import { LinkSkeleton } from "@/components/links-states";
import { MessagePanel } from "@/components/message-panel";
import { NewLinkButton } from "@/components/new-link";
import { Breakdown, ChartPanel, CountingNote, counts, RangePicker, StatStrip } from "@/components/stats";
import { buttonVariants } from "@/components/ui/button";
import { campaignLinks, campaignStats, countCampaignLinks, ownCampaign } from "@/lib/campaigns/queries";
import { imagesOn } from "@/lib/images/limits";
import { appHost } from "@/lib/links/short-url";
import { listPosters } from "@/lib/posters/queries";
import { parseRange } from "@/lib/stats/series";
import { canEdit, requireSpace } from "@/lib/teams/space";

type Props = PageProps<"/dashboard/campaigns/[id]">;
const number = new Intl.NumberFormat("en");

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const campaign = await ownCampaign((await requireSpace()).id, (await params).id);
  return { title: campaign?.name ?? "Campaign not found" };
}

async function Detail({ params, searchParams }: Props) {
  const space = await requireSpace();
  const [{ id }, { days }] = await Promise.all([params, searchParams]);
  const range = parseRange(days);
  const campaign = await ownCampaign(space.id, id);
  if (!campaign) notFound();
  const [stats, links, total, posters] = await Promise.all([
    campaignStats(space.id, id, range),
    campaignLinks(space.id, id, range),
    countCampaignLinks(space.id, id),
    listPosters(space.id, range, undefined, id),
  ]);
  const edit = canEdit(space);
  const designs = posters
    .flatMap(({ id: design, name, template, scans, linkId, code }) =>
      scans === null ? [] : [{ label: `${name} (${code})`, clicks: scans, href: `/dashboard/links/${linkId}/qr/designs/${template}?design=${design}` }],
    )
    .sort((a, b) => b.clicks - a.clicks);

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-muted-foreground">
            <Link
              href="/dashboard/campaigns"
              className="-ml-1 flex min-h-11 items-center rounded-md px-1 font-semibold outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/60 sm:min-h-8"
            >
              Campaigns
            </Link>
            <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
            <span className="truncate">{campaign.name}</span>
          </nav>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-balance break-words sm:text-4xl">{campaign.name}</h1>
          {campaign.note ? <p className="mt-2 max-w-[62ch] text-pretty break-words text-muted-foreground">{campaign.note}</p> : null}
        </div>
        {edit ? (
          <div className="flex flex-wrap gap-2">
            <NewLinkButton host={appHost()} images={imagesOn()} label="New link here" campaign={campaign.id} />
            <AddLinks campaignId={campaign.id} />
            <CampaignTools campaign={{ id: campaign.id, name: campaign.name, note: campaign.note }} />
          </div>
        ) : null}
      </div>

      {total === 0 ? (
        <MessagePanel
          heading="h2"
          title="No links in this campaign yet"
          text={edit ? "Add links you already have, or make a new one here. Their earlier clicks count too." : "They show up here as soon as an editor of the team adds one."}
        >
          {edit ? <AddLinks campaignId={campaign.id} /> : null}
        </MessagePanel>
      ) : (
        <section aria-labelledby="numbers" className="space-y-4 sm:space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <h2 id="numbers" className="text-2xl font-semibold tracking-tight">
              All its links together
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <RangePicker path={`/dashboard/campaigns/${campaign.id}`} range={range} />
              <ExportButton campaignId={campaign.id} name={campaign.name} />
            </div>
          </div>
          <StatStrip stats={[...counts(stats, range, true), { label: "Links clicked", value: number.format(stats.linksClicked), note: `of ${number.format(total)}` }]} />
          <ChartPanel
            stats={stats}
            empty={{ title: `No clicks in the last ${range} days`, text: "Share one of these links or choose a longer period." }}
          />
          <div className="grid gap-4 sm:gap-6 md:grid-cols-2">
            <section aria-labelledby="links" className="min-w-0 rounded-xl border bg-card p-4 shadow-card sm:p-5 md:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 id="links" className="text-lg font-semibold">
                  {number.format(total)} {total === 1 ? "link" : "links"}
                </h3>
                <Link href={`/dashboard/links?campaign=${campaign.id}`} className={buttonVariants({ variant: "ghost" })}>
                  Open in the list
                </Link>
              </div>
              <ul className="mt-2 divide-y">
                {links.map((link) => (
                  <li key={link.id} className="flex items-center gap-4 py-2.5">
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/dashboard/links/${link.id}?days=${range}`}
                        className="block truncate rounded-sm font-semibold underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/60"
                      >
                        {link.code}
                      </Link>
                      <p className="truncate text-sm text-muted-foreground">{link.destination.replace(/^https?:\/\//, "")}</p>
                    </div>
                    <Link
                      href={`/dashboard/links/${link.id}/qr${link.designs > 0 ? "/designs" : ""}`}
                      aria-label={`QR codes of ${link.code}`}
                      className={buttonVariants({ variant: "ghost", className: "max-sm:hidden" })}
                    >
                      {link.designs > 0 ? `${link.designs} ${link.designs === 1 ? "design" : "designs"}` : "QR code"}
                    </Link>
                    <p className="w-20 shrink-0 text-right leading-tight font-semibold tabular-nums">
                      {number.format(link.clicks)}
                      <span className="block text-sm font-normal text-muted-foreground">{link.clicks === 1 ? "click" : "clicks"}</span>
                    </p>
                  </li>
                ))}
              </ul>
              {total > links.length ? <p className="mt-3 text-sm text-muted-foreground">These are the {links.length} with the most clicks.</p> : null}
            </section>
            {designs.length > 0 ? (
              <Breakdown title="Scans per design" unit="Scans" shares={designs} total={designs.reduce((sum, design) => sum + design.clicks, 0)} note="These are scans, not people: one person can scan several times." />
            ) : null}
            <Breakdown title="Sources" shares={stats.sources} total={stats.clicks} />
            <Breakdown title="Where from" shares={stats.referrers} total={stats.clicks} />
            <Breakdown title="Countries" shares={stats.countries} total={stats.clicks} />
            <Breakdown title="Devices" shares={stats.devices} total={stats.clicks} />
            <Breakdown title="Browsers" shares={stats.browsers} total={stats.clicks} />
            <Breakdown title="Operating systems" shares={stats.systems} total={stats.clicks} />
          </div>
          <p className="max-w-[75ch] text-sm text-pretty text-muted-foreground">
            Clicks from before a link joined count too. When a link moves to another campaign, all its clicks move with it. Deleted links are left out.
          </p>
          <CountingNote many />
        </section>
      )}
    </div>
  );
}

export default function CampaignPage(props: Props) {
  return (
    <Suspense fallback={<LinkSkeleton />}>
      <Detail {...props} />
    </Suspense>
  );
}
