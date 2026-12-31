import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Badge, count, PageTitle, rowList, textLink } from "@/components/admin";
import { PauseSwitch } from "@/components/admin-controls";
import { HourChart } from "@/components/hour-chart";
import { StatsSkeleton } from "@/components/links-states";
import { LocalTime } from "@/components/local-time";
import { panel } from "@/components/stats";
import { TrailMarker } from "@/components/trail-marker";
import { requireAdmin } from "@/lib/admin/access";
import { getSecurity, type KindRow } from "@/lib/admin/security";
import { kinds } from "@/lib/security/kinds";
import { cn } from "cn";

export const metadata: Metadata = { title: "Security" };
const number = new Intl.NumberFormat("en");

function Counts({ rows, label }: { rows: KindRow[]; label: string }) {
  return (
    <div className={cn(panel, "overflow-x-auto")}>
      <table className="w-full min-w-xl text-left">
        <caption className="sr-only">{label}</caption>
        <thead>
          <tr className="border-b text-sm text-muted-foreground">
            <th scope="col" className="px-4 py-3 font-semibold sm:px-5">What was refused</th>
            <th scope="col" className="px-3 py-3 text-right font-semibold">24 hours</th>
            <th scope="col" className="px-3 py-3 text-right font-semibold">7 days</th>
            <th scope="col" className="px-4 py-3 text-right font-semibold sm:px-5">30 days</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((row) => (
            <tr key={row.kind} className="align-top">
              <th scope="row" className="px-4 py-3 font-normal sm:px-5">
                <span className="block font-semibold">{kinds[row.kind].name}</span>
                <span className="block max-w-prose text-sm text-pretty text-muted-foreground">{kinds[row.kind].text}</span>
              </th>
              <td className="px-3 py-3 text-right font-semibold tabular-nums">{number.format(row.day)}</td>
              <td className="px-3 py-3 text-right tabular-nums">{number.format(row.week)}</td>
              <td className="px-4 py-3 text-right tabular-nums sm:px-5">{number.format(row.month)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

async function Security() {
  await requireAdmin();
  const data = await getSecurity();
  const attacks = data.kinds.filter(({ kind }) => kinds[kind].level === "attack");
  const busy = data.kinds.filter(({ kind }) => kinds[kind].level === "busy");
  return (
    <div className="space-y-10">
      <p className={cn(panel, "flex items-start gap-3 px-4 py-3")}>
        <TrailMarker active={!data.unusual} className="mt-1" />
        <span className="text-pretty">
          <strong>{data.unusual ? "Unusual activity." : "All quiet."}</strong>{" "}
          {data.unusual
            ? `${number.format(data.unusual)} suspicious requests were refused within one hour. If the site gets slow, turn on Attack Mode in Vercel, under Firewall.`
            : "There were few suspicious requests in the last two hours."}
        </span>
      </p>

      <section aria-labelledby="switches" className="space-y-3">
        <h2 id="switches" className="text-2xl font-semibold tracking-tight">Emergency switches</h2>
        <p className="text-muted-foreground">Short links, and people who are signed in, go on working in every case.</p>
        <ul className={rowList}>
          {data.pauses.map(({ id, name, text, since }) => (
            <li key={id} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:gap-4 sm:px-5">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 text-[1.0625rem] font-semibold">
                  {name}
                  {since ? <Badge alert>Paused</Badge> : <Badge>Open</Badge>}
                </p>
                <p className="text-sm text-pretty text-muted-foreground">
                  {since ? <>Paused since <LocalTime iso={since} />. </> : null}
                  {text}
                </p>
              </div>
              <div className="shrink-0">
                <PauseSwitch name={id} title={name} text={text} paused={since !== null} />
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="hours" className="space-y-3">
        <h2 id="hours" className="text-2xl font-semibold tracking-tight">Suspicious requests, last 24 hours</h2>
        <HourChart hours={data.perHour} />
      </section>

      <section aria-labelledby="refused" className="space-y-3">
        <h2 id="refused" className="text-2xl font-semibold tracking-tight">What TapTrail refused</h2>
        {attacks.length > 0 ? <Counts rows={attacks} label="Suspicious requests" /> : <p>Nothing in the last 30 days.</p>}
        <p className="text-sm text-muted-foreground">
          Saved as totals for each hour, without addresses. Attacks that Vercel stops by itself are not in here.
        </p>
      </section>

      <section aria-labelledby="busy" className="space-y-3">
        <h2 id="busy" className="text-2xl font-semibold tracking-tight">Limits that accounts reached</h2>
        {busy.length > 0 ? <Counts rows={busy} label="Limits of accounts" /> : <p>Nobody reached a limit in the last 30 days.</p>}
        {data.accounts.length > 0 ? (
          <>
            <h3 className="pt-4 text-lg font-semibold">Accounts with the most, last 7 days</h3>
            <ul className={rowList}>
              {data.accounts.map((account) => (
                <li key={account.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3 sm:px-5">
                  <div className="min-w-0">
                    <Link href={`/admin/users/${encodeURIComponent(account.id)}`} className={cn(textLink, "font-semibold break-all")}>
                      {account.email ?? "Deleted account"}
                    </Link>
                    <p className="text-sm text-muted-foreground">{account.kinds.join(", ")}</p>
                  </div>
                  <span className="tabular-nums">{count(account.count, "time")}</span>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </section>
    </div>
  );
}

export default function SecurityPage() {
  return (
    <>
      <PageTitle title="Security">What TapTrail refused, and what you can pause during an attack.</PageTitle>
      <Suspense fallback={<StatsSkeleton />}>
        <Security />
      </Suspense>
    </>
  );
}
