import { ArrowUpRight, CalendarClock, ChevronRight, Lock, MousePointerClick } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ExportButton } from "@/components/export-button";
import { LinkCheck } from "@/components/link-check";
import { LinkToolbar } from "@/components/link-actions";
import { LinkSkeleton } from "@/components/links-states";
import { LocalDate, LocalTime } from "@/components/local-time";
import { Breakdown, ChartPanel, CountingNote, counts, RangePicker, StatStrip } from "@/components/stats";
import { TrailMarker } from "@/components/trail-marker";
import { markActive } from "@/lib/activity";
import { canEdit, requireSpace } from "@/lib/teams/space";
import { toCheck } from "@/lib/checks/result";
import { getOwnLink, toItem } from "@/lib/links/queries";
import { appHost } from "@/lib/links/short-url";
import { listPosters } from "@/lib/posters/queries";
import { getStats } from "@/lib/stats/queries";
import { parseRange } from "@/lib/stats/series";

type Props = PageProps<"/dashboard/links/[id]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const space = await requireSpace();
  const link = await getOwnLink(space.id, (await params).id);
  return { title: link?.code ?? "Link not found" };
}

const number = new Intl.NumberFormat("en");

const notices = {
  blocked: {
    title: "TapTrail disabled this link.",
    text: "It may break the rules or lead somewhere unsafe. Visitors cannot open it and it cannot be changed.",
  },
  off: { title: "This link is off.", text: "Visitors see “This trail ends here” until you turn it on." },
  expired: {
    title: "This link has expired.",
    text: "Visitors see a page that says so. To open it again, edit the link and change or remove the date.",
  },
  full: {
    title: "This link reached its click limit.",
    text: "Visitors see a page that says so. To open it again, edit the link and raise or remove the limit.",
  },
};

async function LinkDetail({ params, searchParams }: Props) {
  const space = await requireSpace();
  const [{ id }, { days }] = await Promise.all([params, searchParams]);
  const range = parseRange(days);
  const [row, stats, posters] = await Promise.all([
    getOwnLink(space.id, id),
    getStats(space.id, id, range),
    listPosters(space.id, range, id),
  ]);
  if (!row || !stats) notFound();
  markActive(space.userId);
  const link = toItem(row, new Date());
  const designs = posters
    .flatMap(({ id: design, name, template, scans }) =>
      scans === null
        ? []
        : [{ label: name, clicks: scans, href: `/dashboard/links/${row.id}/qr/designs/${template}?design=${design}` }],
    )
    .sort((a, b) => b.clicks - a.clicks);

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-muted-foreground">
            <Link
              href="/dashboard/links"
              className="-ml-1 flex min-h-11 items-center rounded-md px-1 font-semibold outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/60 sm:min-h-8"
            >
              Links
            </Link>
            <ChevronRight aria-hidden="true" className="size-4" />
            <span className="truncate">{link.code}</span>
          </nav>
          <h1 className="mt-1 flex items-center gap-3 text-2xl font-semibold tracking-tight sm:text-4xl">
            <TrailMarker active={link.state === "on"} className="h-7 w-3.5 sm:h-8 sm:w-4" />
            <span className="min-w-0 break-words">
              <span className="font-normal text-muted-foreground">{appHost()}/</span>
              <wbr />
              {link.code}
            </span>
          </h1>
          {link.image ? (
            <p className="mt-3 flex min-w-0 items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element -- private, shown to its owner only */}
              <img
                src={`/api/images/${link.image.id}`}
                alt=""
                width={64}
                height={64}
                className="size-16 shrink-0 rounded-lg border bg-muted object-cover"
              />
              <span className="min-w-0">
                <span className="block truncate font-semibold">{link.image.title ?? "Image"}</span>
                <a
                  href={link.destination}
                  rel="noreferrer noopener"
                  target="_blank"
                  className="flex min-h-11 w-fit items-center gap-1 rounded-sm text-muted-foreground underline underline-offset-4 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/60 sm:min-h-6"
                >
                  See the page
                  <ArrowUpRight aria-hidden="true" className="size-4 shrink-0" />
                  <span className="sr-only">(opens in a new tab)</span>
                </a>
              </span>
            </p>
          ) : (
            <p className="mt-2 flex min-w-0 items-center gap-1.5 text-muted-foreground">
              <span className="shrink-0">Leads to</span>
              <a
                href={link.destination}
                title={link.destination}
                rel="noreferrer noopener"
                target="_blank"
                className="flex min-h-11 min-w-0 items-center gap-1 rounded-sm font-semibold text-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/60 sm:min-h-6"
              >
                <span className="truncate">{link.destination.replace(/^https?:\/\//, "")}</span>
                <ArrowUpRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </p>
          )}
          {link.locked || link.expiresAt || link.clickLimit !== null ? (
            <ul aria-label="Settings" className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2 text-muted-foreground [&_svg]:size-4 [&_svg]:shrink-0">
              {link.locked ? (
                <li className="flex items-center gap-1.5">
                  <Lock aria-hidden="true" />
                  Password
                </li>
              ) : null}
              {link.expiresAt ? (
                <li className="flex items-center gap-1.5">
                  <CalendarClock aria-hidden="true" />
                  <span>
                    {link.state === "expired" ? "Expired" : "Expires"} <LocalTime iso={link.expiresAt} />
                  </span>
                </li>
              ) : null}
              {link.clickLimit !== null ? (
                <li className="flex items-center gap-1.5 tabular-nums">
                  <MousePointerClick aria-hidden="true" />
                  {number.format(link.clicks)} of {number.format(link.clickLimit)} clicks used
                </li>
              ) : null}
            </ul>
          ) : null}
          {link.campaign ? (
            <p className="mt-2 text-muted-foreground">
              In the campaign{" "}
              <Link
                href={`/dashboard/campaigns/${link.campaign.id}`}
                className="rounded-sm font-semibold text-foreground underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/60"
              >
                {link.campaign.name}
              </Link>
            </p>
          ) : null}
          {link.tags.length > 0 ? (
            <ul aria-label="Tags" className="mt-3 flex flex-wrap gap-1.5">
              {link.tags.map((tag) => (
                <li key={tag} className="max-w-full truncate rounded-md bg-trail-tint px-1.5">
                  {tag}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <LinkToolbar link={link} canEdit={canEdit(space)} />
      </div>

      {link.state === "on" ? null : (
        <p className="rounded-xl border border-dashed border-input px-4 py-3">
          <strong>{notices[link.state].title}</strong> {notices[link.state].text}
        </p>
      )}

      {link.image || link.state === "blocked" ? null : (
        <LinkCheck id={link.id} check={toCheck(row.check, row.destination)} on={link.state === "on"} canEdit={canEdit(space)} />
      )}

      <section aria-labelledby="trail" className="space-y-4 sm:space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 sm:pt-4">
          <h2 id="trail" className="text-2xl font-semibold tracking-tight">
            The trail
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <RangePicker path={`/dashboard/links/${link.id}`} range={range} />
            <ExportButton linkId={link.id} name={`${appHost()}/${link.code}`} />
          </div>
        </div>
        <StatStrip
          stats={[
            ...counts(stats, range),
            { label: "All clicks", value: number.format(link.clicks), note: <>Since <LocalDate iso={row.createdAt.toISOString()} /></> },
          ]}
        />
        <ChartPanel
          stats={stats}
          empty={
            link.clicks === 0
              ? {
                  title: "Nobody has come this way yet",
                  text: "Share the link or its QR code. Clicks show up here within seconds.",
                }
              : {
                  title: `No clicks in the last ${range} days`,
                  text: "Choose a longer period to see earlier clicks.",
                }
          }
        />
        <div className="grid gap-4 sm:gap-6 md:grid-cols-2 md:[&>:last-child:nth-child(odd)]:col-span-2">
          {designs.length > 0 ? (
            <Breakdown
              title="Scans per design"
              unit="Scans"
              shares={designs}
              total={designs.reduce((sum, design) => sum + design.clicks, 0)}
              note="These are scans, not people: one person can scan several times."
            />
          ) : null}
          <Breakdown title="Sources" shares={stats.sources} total={stats.clicks} />
          <Breakdown title="Where from" shares={stats.referrers} total={stats.clicks} />
          <Breakdown title="Countries" shares={stats.countries} total={stats.clicks} />
          <Breakdown title="Regions (approximate)" shares={stats.regions} total={stats.clicks} />
          <Breakdown title="Devices" shares={stats.devices} total={stats.clicks} />
          <Breakdown title="Browsers" shares={stats.browsers} total={stats.clicks} />
          <Breakdown title="Operating systems" shares={stats.systems} total={stats.clicks} />
        </div>
        <CountingNote />
      </section>
    </div>
  );
}

export default function LinkPage(props: Props) {
  return (
    <Suspense fallback={<LinkSkeleton />}>
      <LinkDetail {...props} />
    </Suspense>
  );
}
