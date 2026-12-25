import Link from "next/link";
import { DayStart } from "@/components/local-time";
import { TrailChart } from "@/components/trail-chart";
import { CLICK_BURST } from "@/lib/security/rate-limit";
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
  stats: Pick<Stats, "series" | "clicks" | "skipped">;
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
      <p className="mt-3 text-sm text-pretty text-muted-foreground">
        <DayStart />
        {stats.skipped > 0
          ? ` ${number.format(stats.skipped)} more ${stats.skipped === 1 ? "visit was" : "visits were"} left out, because more than ${CLICK_BURST} came from one network in a short time.`
          : null}
      </p>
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

const percent = (part: number) => (part > 0 && part < 0.005 ? "<1%" : `${Math.round(part * 100)}%`);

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
              {total > 0 ? percent(share.clicks / total) : null}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

const meanings = (many: boolean) => [
  [
    "Click",
    "Someone was sent on to your address. Opening a link twice is two clicks. On a link with a password or a limit, it counts when they get through.",
  ],
  [
    "Visitor",
    `Clicks on the same day from the same network and browser are one visitor${many ? " for each link" : ""}. Someone who returns the next day counts again, and two people with the same phone on one Wi-Fi can count as one.`,
  ],
  [
    "Bot",
    "Search engines, link previews in chat apps, and pages a browser loads ahead of time. They are left out. A bot that pretends to be a browser can slip through.",
  ],
  ["Country", "Where the visitor’s internet address is registered. With a VPN, that is the country of the VPN."],
  [
    "Device, browser and system",
    "What the browser says about itself. iPads often say they are a Mac, and apps such as Instagram show up as Safari or Chrome.",
  ],
] as const;

/** The meaning of every number, once. The README repeats it for developers. */
export const CountingNote = ({ many = false }: { many?: boolean }) => (
  <details className="max-w-[75ch]">
    <summary className="inline-flex min-h-11 cursor-pointer items-center rounded-md text-sm font-semibold text-muted-foreground underline underline-offset-4 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/60 sm:min-h-9">
      How clicks are counted
    </summary>
    <dl className="mt-2 space-y-3 text-pretty">
      {meanings(many).map(([word, text]) => (
        <div key={word}>
          <dt className="font-semibold">{word}</dt>
          <dd className="text-muted-foreground">{text}</dd>
        </div>
      ))}
    </dl>
  </details>
);
