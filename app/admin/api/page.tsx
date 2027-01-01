import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Badge, count, Empty, ListSkeleton, NextPage, one, PageTitle, rowList, SearchBar, textLink } from "@/components/admin";
import { RevokeToken } from "@/components/admin-controls";
import { StatsSkeleton } from "@/components/links-states";
import { LocalDate, LocalTime } from "@/components/local-time";
import { ChartPanel, RangePicker, StatStrip, trend } from "@/components/stats";
import { requireAdmin } from "@/lib/admin/access";
import { apiOverview, searchTokens } from "@/lib/admin/api";
import { parseRange } from "@/lib/stats/series";
import { cn } from "cn";

export const metadata: Metadata = { title: "API" };
const path = "/admin/api";
const number = new Intl.NumberFormat("en");
type Props = Pick<PageProps<"/admin/api">, "searchParams">;

async function Overview({ searchParams }: Props) {
  await requireAdmin();
  const range = parseRange((await searchParams).days);
  const use = await apiOverview(range);
  const { files, rows, links } = use.uploads;
  return (
    <section aria-labelledby="use" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="use" className="text-2xl font-semibold tracking-tight">Use</h2>
        <RangePicker path={path} range={range} />
      </div>
      <StatStrip
        stats={[
          { label: "Requests", value: number.format(use.requests), note: trend(use.requests, use.before, range) },
          { label: "Answered with an error", value: number.format(use.errors), note: use.requests > 0 ? `${Math.round((use.errors / use.requests) * 100)}% of requests` : "No requests yet" },
          { label: "Active keys", value: number.format(use.keys), note: `${number.format(use.used)} used in this period` },
          { label: "CSV uploads", value: number.format(files), note: `${number.format(links)} links from ${count(rows, "row")}` },
        ]}
      />
      <ChartPanel kind="requests" className="h-44 lg:h-52" stats={{ series: use.series, clicks: use.requests, skipped: 0 }} empty={{ title: "No requests in this period", text: "Requests show up here as soon as a program uses a key." }} />
    </section>
  );
}

async function Keys({ searchParams }: Props) {
  await requireAdmin();
  const params = await searchParams;
  const range = parseRange(params.days);
  const days = String(range);
  const q = one(params.q);
  const { tokens, next } = await searchTokens(q, range, one(params.before));
  return (
    <section aria-labelledby="keys" className="space-y-3">
      <h2 id="keys" className="text-2xl font-semibold tracking-tight">Keys</h2>
      <SearchBar path={path} label="Search keys" placeholder="Search by email or team" query={q} keep={{ days }} />
      {tokens.length === 0 ? (
        <Empty title={q ? "No keys found" : "Nobody has made a key yet"} />
      ) : (
        <ul className={rowList}>
          {tokens.map((token) => (
            <li key={token.id} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:gap-4 sm:px-5">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 font-semibold">
                  <span className="min-w-0 break-words">{token.name}</span>
                  {token.state === "active" ? null : <Badge>{token.state === "revoked" ? "Revoked" : "Expired"}</Badge>}
                </p>
                <p className="mt-0.5 flex flex-wrap gap-x-4 text-sm text-muted-foreground tabular-nums">
                  <Link href={`/admin/users/${encodeURIComponent(token.owner.id)}`} className={cn(textLink, "break-all underline")}>{token.owner.name}</Link>
                  <span>Ends in {token.ending}</span>
                  <span>{token.canWrite ? "Read and write" : "Read"}</span>
                  <span>{count(token.requests, "request")}, {count(token.errors, "error")}</span>
                  <span>Made <LocalDate iso={token.made} /></span>
                  <span>{token.lastUsed ? <>Last used <LocalTime iso={token.lastUsed} /></> : "Never used"}</span>
                </p>
              </div>
              {token.state === "active" ? <div className="shrink-0"><RevokeToken id={token.id} name={`${token.name}, ends in ${token.ending}`} /></div> : null}
            </li>
          ))}
        </ul>
      )}
      {next ? <NextPage path={path} params={{ q, days, before: next }} label="Older keys" /> : null}
    </section>
  );
}

export default function AdminApiPage({ searchParams }: PageProps<"/admin/api">) {
  return (
    <>
      <PageTitle title="API">Use of the public API and of CSV uploads. To stop either for everyone, use the switches under Security.</PageTitle>
      <div className="space-y-10">
        <Suspense fallback={<StatsSkeleton />}>
          <Overview searchParams={searchParams} />
        </Suspense>
        <Suspense fallback={<ListSkeleton />}>
          <Keys searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}
