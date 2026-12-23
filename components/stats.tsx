import Link from "next/link";
import { TrailChart } from "@/components/trail-chart";
import type { Share, Stats } from "@/lib/stats/queries";
import { change, RANGES, type Range } from "@/lib/stats/series";
import { cn } from "cn";

const number = new Intl.NumberFormat("en");
const dayName = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });

export const panel = "rounded-xl border bg-card text-card-foreground shadow-card";

export type Stat = { label: string; value: string; note?: React.ReactNode; href?: string };

/** One strip of figures, split by hairlines. */
export function StatStrip({ stats }: { stats: Stat[] }) {
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border lg:grid-cols-4">
      {stats.map(({ label, value, note, href }) => (
        <div key={label} className="flex min-w-0 flex-col bg-card p-4 sm:p-5">
          <dt className="font-semibold text-muted-foreground">{label}</dt>
          <dd
            className={cn(
              "mt-1.5 truncate pb-1 font-bold tracking-tight tabular-nums sm:text-3xl",
              href ? "text-lg leading-8" : "text-2xl",
            )}
          >
            {href ? (
              <Link
                href={href}
                className="rounded-sm underline decoration-marker decoration-3 underline-offset-6 outline-none hover:decoration-4 focus-visible:ring-3 focus-visible:ring-ring/60"
              >
                {value}
              </Link>
            ) : (
              value
            )}
          </dd>
          {note ? <dd className="mt-1 text-sm text-muted-foreground">{note}</dd> : null}
        </div>
      ))}
    </dl>
  );
}

export function trend(now: number, before: number, range: Range): string {
  const percent = change(now, before);
  if (percent === null) return `None in the ${range} days before`;
  if (percent === 0) return `Same as the ${range} days before`;
  return `${percent > 0 ? "+" : "−"}${number.format(Math.abs(percent))}% on the ${range} days before`;
}

export function busiest(stats: Stats): Stat {
  const day = stats.series.reduce((best, next) => (next.clicks > best.clicks ? next : best));
  return day.clicks === 0
    ? { label: "Busiest day", value: "None yet" }
    : {
        label: "Busiest day",
        value: new Intl.DateTimeFormat("en", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(day.day)),
        note: `${number.format(day.clicks)} ${day.clicks === 1 ? "click" : "clicks"}`,
      };
}

export function RangePicker({ path, range }: { path: string; range: Range }) {
  return (
    <nav aria-label="Period" className="flex rounded-lg bg-muted p-1">
      {RANGES.map((days) => (
        <Link
          key={days}
          href={`${path}?days=${days}` as never}
          scroll={false}
          aria-current={days === range ? "true" : undefined}
          className="flex min-h-10 items-center rounded-md px-3 pt-[0.2em] font-semibold text-muted-foreground transition-colors duration-150 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/60 aria-[current=true]:bg-card aria-[current=true]:text-foreground aria-[current=true]:shadow-xs sm:min-h-8 dark:aria-[current=true]:bg-accent"
        >
          {days} days
        </Link>
      ))}
    </nav>
  );
}

export function ChartPanel({
  stats,
  empty,
  className,
}: {
  stats: Pick<Stats, "series" | "clicks">;
  empty: { title: string; text: string };
  className?: string;
}) {
  return (
    <div className={cn(panel, "p-4 pb-2 sm:px-6 sm:pt-6 sm:pb-3")}>
      <div className="relative">
        <TrailChart series={stats.series} className={className} />
        {stats.clicks === 0 ? (
          <div className="absolute inset-0 flex items-center justify-center pl-9">
            <div className="max-w-sm rounded-xl border bg-popover p-5 text-center shadow-float">
              <h3 className="text-lg font-bold">{empty.title}</h3>
              <p className="mt-1 text-pretty text-muted-foreground">{empty.text}</p>
            </div>
          </div>
        ) : null}
      </div>
      {stats.clicks > 0 ? (
        <details className="group mt-1">
          <summary className="inline-flex min-h-11 cursor-pointer items-center rounded-md text-sm font-semibold text-muted-foreground underline underline-offset-4 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/60 sm:min-h-9">
            <span className="group-open:hidden">Show as a table</span>
            <span className="hidden group-open:inline">Hide the table</span>
          </summary>
          <div className="mt-2 max-h-80 overflow-auto rounded-lg border">
            <table className="w-full text-left tabular-nums">
              <caption className="sr-only">Clicks and unique visitors per day</caption>
              <thead className="sticky top-0 bg-muted text-sm">
                <tr>
                  <th scope="col" className="px-4 py-2 font-semibold">Day</th>
                  <th scope="col" className="px-4 py-2 text-right font-semibold">Clicks</th>
                  <th scope="col" className="px-4 py-2 text-right font-semibold">Unique visitors</th>
                </tr>
              </thead>
              <tbody>
                {stats.series.toReversed().map((day) => (
                  <tr key={day.day} className="border-t">
                    <th scope="row" className="px-4 py-2 font-normal">{dayName.format(new Date(day.day))}</th>
                    <td className="px-4 py-2 text-right">{number.format(day.clicks)}</td>
                    <td className="px-4 py-2 text-right">{number.format(day.visitors)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      ) : null}
    </div>
  );
}

/** Ranked rows; the tint behind each one repeats the number beside it. */
export function Breakdown({
  title,
  shares,
  total,
  none = "Nothing in this period.",
}: {
  title: string;
  shares: Share[];
  total: number;
  none?: string;
}) {
  const most = Math.max(1, ...shares.map((share) => share.clicks));
  return (
    <section className={cn(panel, "min-w-0 p-4 sm:p-5")}>
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="text-lg font-bold">{title}</h3>
        {shares.length > 0 ? <span className="text-sm text-muted-foreground">Clicks</span> : null}
      </div>
      {shares.length === 0 ? <p className="mt-3 text-muted-foreground">{none}</p> : null}
      <ol className="mt-3 space-y-1">
        {shares.map((share) => (
          <li key={share.href ?? share.label} className="relative flex min-h-10 items-center gap-4 px-3 pt-[0.15em]">
            <span
              aria-hidden="true"
              className="absolute inset-y-0 left-0 rounded-md bg-trail-tint"
              style={{ width: `${Math.max(1.5, (share.clicks / most) * 100)}%` }}
            />
            {share.href ? (
              <Link
                href={share.href as never}
                className="relative min-w-0 flex-1 truncate rounded-sm font-semibold underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/60"
              >
                {share.label}
              </Link>
            ) : (
              <span className="relative min-w-0 flex-1 truncate">{share.label}</span>
            )}
            <span className="relative font-semibold tabular-nums">{number.format(share.clicks)}</span>
            <span className="relative w-10 text-right text-sm text-muted-foreground tabular-nums">
              {total > 0 ? `${Math.round((share.clicks / total) * 100)}%` : null}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

export const CountingNote = ({ many = false }: { many?: boolean }) => (
  <p className="max-w-[75ch] text-sm text-muted-foreground">
    Bots and link previews are left out. A visitor is counted once a day
    {many ? " for each link" : ""}, so someone who returns the next day counts again. Days follow
    UTC.
  </p>
);
