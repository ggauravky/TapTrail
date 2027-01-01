import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { count, PageTitle, textLink } from "@/components/admin";
import { StatsSkeleton } from "@/components/links-states";
import { LocalTime } from "@/components/local-time";
import { Breakdown, ChartPanel, panel, RangePicker, StatStrip, trend } from "@/components/stats";
import { TrailMarker } from "@/components/trail-marker";
import { Skeleton } from "@/components/ui/skeleton";
import { requireAdmin } from "@/lib/admin/access";
import { getHealth, type Service } from "@/lib/admin/health";
import { countOpenReports, getOverview } from "@/lib/admin/overview";
import { getSecurityNotice } from "@/lib/admin/security";
import { parseRange } from "@/lib/stats/series";
import { cn } from "cn";

export const metadata: Metadata = { title: { absolute: "Admin | TapTrail" } };

const number = new Intl.NumberFormat("en");
const UNKNOWN = "Not available";

async function Numbers({ searchParams }: Pick<PageProps<"/admin">, "searchParams">) {
  await requireAdmin();
  const range = parseRange((await searchParams).days);
  const [data, reports, security] = await Promise.all([getOverview(range), countOpenReports(), getSecurityNotice()]);
  const { people, active, links } = data;
  const fresh = (week: number, month: number) => `${number.format(week)} in 7 days, ${number.format(month)} in 30`;

  return (
    <div className="space-y-6">
      {security.recent !== null || security.paused.length > 0 ? (
        <p className={cn(panel, "flex items-center gap-3 px-4 py-3 font-semibold")}>
          <TrailMarker />
          <Link href="/admin/security" className={cn(textLink, "underline")}>
            {[
              security.recent !== null && `${number.format(security.recent)} suspicious requests in one hour`,
              security.paused.length > 0 && `Paused: ${security.paused.join(", ").toLowerCase()}`,
            ].filter(Boolean).join(". ")}
          </Link>
        </p>
      ) : null}
      {reports > 0 ? (
        <p className={cn(panel, "flex items-center gap-3 px-4 py-3 font-semibold")}>
          <TrailMarker />
          <Link href="/admin/reports" className={cn(textLink, "underline")}>
            {count(reports, "report")} to review
          </Link>
        </p>
      ) : null}

      <section aria-labelledby="users" className="space-y-3">
        <h2 id="users" className="text-2xl font-semibold tracking-tight">Users</h2>
        <StatStrip
          stats={[
            { label: "Accounts", value: people ? number.format(people.total) : UNKNOWN, note: people ? undefined : "Could not be counted" },
            { label: "New in 7 days", value: people ? number.format(people.new7) : UNKNOWN, note: people ? `${number.format(people.new30)} in 30 days` : undefined },
            { label: "Active in 7 days", value: number.format(active.week), note: `${number.format(active.month)} in 30 days` },
            { label: "Blocked", value: number.format(data.blockedUsers) },
          ]}
        />
        <p className="text-sm text-muted-foreground">Active means they made a link or opened one of their link pages.</p>
      </section>

      <section aria-labelledby="links" className="space-y-3">
        <h2 id="links" className="text-2xl font-semibold tracking-tight">Links</h2>
        <StatStrip
          stats={[
            { label: "Links made", value: number.format(links.total), note: `New: ${fresh(links.new7, links.new30)}` },
            { label: "Active", value: number.format(links.on), note: links.full > 0 ? `${number.format(links.full)} more at their limit` : undefined },
            { label: "Turned off", value: number.format(links.off), note: `${number.format(links.blocked)} more disabled by admins` },
            { label: "Deleted", value: number.format(links.deleted), note: `${number.format(links.expired)} others expired` },
          ]}
        />
      </section>

      <section aria-labelledby="clicks" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="clicks" className="text-2xl font-semibold tracking-tight">Clicks</h2>
          <RangePicker path="/admin" range={range} />
        </div>
        <StatStrip
          stats={[
            { label: "All clicks", value: number.format(links.clicks) },
            { label: "Today", value: number.format(data.today.clicks), note: `${number.format(data.today.bots)} from bots, not included` },
            { label: `Last ${range} days`, value: number.format(data.clicks), note: trend(data.clicks, data.clicksBefore, range) },
            { label: "Bots and previews", value: number.format(data.bots), note: `Last ${range} days, not counted as clicks` },
          ]}
        />
        <div className="grid gap-6 pt-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <ChartPanel
            stats={data}
            className="h-44 lg:h-52"
            empty={{ title: "No clicks in this period", text: "Clicks on any short link show up here within a minute." }}
          />
          <Breakdown
            title="Top destinations"
            shares={data.domains.map((row) => ({
              label: `${row.host} (${count(row.links, "link")})`,
              clicks: row.clicks,
              href: `/admin/links?q=${encodeURIComponent(row.host)}`,
            }))}
            total={links.clicks}
            none="The sites that links lead to appear here."
          />
        </div>
        <p className="text-sm text-muted-foreground">
          Days follow UTC. Top destinations cover all time. Numbers refresh every minute, last at{" "}
          <LocalTime iso={data.at} />.
        </p>
      </section>
    </div>
  );
}

const credits = new Intl.NumberFormat("en", { maximumFractionDigits: 1 });

/** Time enough to act before a free plan ends. */
const WARN_AT = 0.8;

const bytes = (amount: number) => {
  if (amount < 1000) return `${amount} B`;
  const units = ["kB", "MB", "GB"];
  let value = amount;
  let unit = -1;
  while (value >= 1000 && unit < units.length - 1) {
    value /= 1000;
    unit++;
  }
  return `${value.toLocaleString("en", { maximumFractionDigits: 1 })} ${units[unit]}`;
};

function ServicePanel({
  name,
  service,
  format,
  what,
}: {
  name: string;
  service: Service;
  format: (amount: number) => string;
  what: string;
}) {
  const { up, ms, usage } = service;
  return (
    <div className="bg-card p-4 sm:p-5">
      <h3 className="font-semibold text-muted-foreground">{name}</h3>
      <p className={cn("mt-1.5 text-2xl font-semibold tracking-tight", !up && "text-destructive")}>
        {up ? "Working" : "Not answering"}
      </p>
      {ms === null ? null : <p className="text-sm text-muted-foreground tabular-nums">Answered in {number.format(ms)} ms</p>}
      {usage ? (
        <>
          <p className="mt-3 tabular-nums">
            {format(usage.used)}
            {usage.limit ? ` of ${format(usage.limit)}` : ""} {what}
          </p>
          {usage.limit ? (
            <div
              role="meter"
              aria-label={`${name}: free plan used`}
              aria-valuemin={0}
              aria-valuemax={usage.limit}
              aria-valuenow={usage.used}
              aria-valuetext={`${format(usage.used)} of ${format(usage.limit)}`}
              className="mt-2 h-2 overflow-hidden rounded-[2px] bg-muted"
            >
              <div
                className="h-full min-w-0.5 rounded-[2px] bg-trail"
                style={{ width: `${Math.min(100, (usage.used / usage.limit) * 100)}%` }}
              />
            </div>
          ) : null}
          {usage.limit && usage.used >= usage.limit * WARN_AT ? (
            <p role="alert" className="mt-2 font-semibold text-destructive">
              {Math.floor((usage.used / usage.limit) * 100)}% of the free plan is used.
            </p>
          ) : null}
        </>
      ) : up ? (
        <p className="mt-3 text-muted-foreground">Usage not available</p>
      ) : null}
    </div>
  );
}

async function Health() {
  await requireAdmin();
  const { postgres, redis, signIn, images, errors, checks } = await getHealth();
  return (
    <section aria-labelledby="health" className="space-y-3">
      <h2 id="health" className="text-2xl font-semibold tracking-tight">Health</h2>
      <div className="grid gap-px overflow-hidden rounded-xl border bg-border md:grid-cols-2">
        <ServicePanel name="Database (Neon)" service={postgres} format={bytes} what="on the free plan" />
        <ServicePanel name="Cache (Upstash Redis)" service={redis} format={bytes} what="stored" />
        <ServicePanel name="Sign-in (Google)" service={signIn} format={number.format} what="" />
        {images ? (
          <ServicePanel name="Images (Cloudinary)" service={images} format={credits.format} what="credits in 30 days" />
        ) : (
          <div className="bg-card p-4 sm:p-5">
            <h3 className="font-semibold">Images (Cloudinary)</h3>
            <p className="mt-3 text-muted-foreground">Not set up. The image option is hidden.</p>
          </div>
        )}
      </div>
      <p className="max-w-[75ch] text-sm text-muted-foreground">
        The database size covers this database only. Computing time, Redis commands and Vercel usage are not
        available to the app: see the Neon, Upstash and Vercel dashboards.
      </p>
      <div className={cn(panel, "p-4 sm:p-5")}>
        <h3 className="text-lg font-semibold">Broken link check</h3>
        {checks === null ? (
          <p className="mt-2 text-muted-foreground">Not available while the database does not answer.</p>
        ) : checks.last === null ? (
          <p className="mt-2 text-muted-foreground">It has not run yet. It runs once a night.</p>
        ) : (
          <p className="mt-2 text-muted-foreground tabular-nums">
            {number.format(checks.checked)} {checks.checked === 1 ? "link" : "links"} checked in 7 days, {number.format(checks.broken)} broken now.
            Last check <LocalTime iso={checks.last.toISOString()} />
          </p>
        )}
      </div>
      <div className={cn(panel, "p-4 sm:p-5")}>
        <h3 className="text-lg font-semibold">Recent errors</h3>
        {errors === null ? (
          <p className="mt-2 text-muted-foreground">Not available while Redis does not answer. Vercel’s logs still have them.</p>
        ) : errors.length === 0 ? (
          <p className="mt-2 text-muted-foreground">None recorded.</p>
        ) : (
          <ol className="relative mt-2 max-h-80 divide-y overflow-y-auto" tabIndex={0} aria-label="Recent errors, newest first">
            {errors.map((error, index) => (
              <li key={index} className="flex flex-wrap items-baseline gap-x-4 py-2">
                <span className="min-w-0 flex-1 basis-60 font-semibold break-words">{error.where}</span>
                <span className="break-all text-muted-foreground">{error.what}</span>
                <span className="text-sm text-muted-foreground"><LocalTime iso={error.at} /></span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}

export default function AdminPage({ searchParams }: PageProps<"/admin">) {
  return (
    <>
      <PageTitle title="Overview" />
      <div className="space-y-10">
        <Suspense fallback={<StatsSkeleton />}>
          <Numbers searchParams={searchParams} />
        </Suspense>
        <Suspense fallback={<Skeleton className="h-64 rounded-xl" />}>
          <Health />
        </Suspense>
      </div>
    </>
  );
}
