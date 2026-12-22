import Link from "next/link";
import { Shares } from "@/components/shares";
import { TrailChart } from "@/components/trail-chart";
import type { getStats } from "@/lib/stats/queries";
import { RANGES, type Range } from "@/lib/stats/series";
import { cn } from "cn";

const number = new Intl.NumberFormat("en");
const dayName = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });

type Stats = NonNullable<Awaited<ReturnType<typeof getStats>>>;

export function LinkStats({
  id,
  range,
  total,
  stats,
}: {
  id: string;
  range: Range;
  total: number;
  stats: Stats;
}) {
  return (
    <section aria-labelledby="trail" className="mt-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="trail" className="text-2xl font-semibold tracking-tight">
          The trail
        </h2>
        <nav aria-label="Period" className="flex rounded-lg border bg-card p-0.5">
          {RANGES.map((days) => (
            <Link
              key={days}
              href={`/dashboard/links/${id}?days=${days}`}
              scroll={false}
              aria-current={days === range ? "true" : undefined}
              className={cn(
                "flex min-h-10 items-center rounded-md px-3 outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring",
                days === range && "bg-primary text-primary-foreground hover:bg-primary",
              )}
            >
              {days} days
            </Link>
          ))}
        </nav>
      </div>

      <dl className="mt-5 flex flex-wrap gap-x-12 gap-y-4">
        {[
          ["Clicks", stats.clicks, "bg-trail"],
          ["Unique visitors", stats.visitors, "bg-trail-line"],
          ["Clicks since created", total, null],
        ].map(([label, value, swatch]) => (
          <div key={label as string} className="flex flex-col-reverse">
            <dt className="flex items-center gap-2 text-muted-foreground">
              {swatch ? (
                <span
                  aria-hidden="true"
                  className={cn("h-1.5 w-4 rounded-[2px]", swatch as string)}
                />
              ) : null}
              {label}
            </dt>
            <dd className="text-4xl font-semibold tabular-nums">{number.format(value as number)}</dd>
          </div>
        ))}
      </dl>

      {stats.clicks === 0 ? (
        <div className="mt-6 rounded-lg border bg-card px-5 py-10">
          <h3 className="text-lg font-semibold">
            {total === 0 ? "Nobody has come this way yet" : `No clicks in the last ${range} days`}
          </h3>
          <p className="mt-1 max-w-[56ch] text-muted-foreground">
            {total === 0
              ? "Share the link or its QR code. Clicks show up here seconds after someone opens it."
              : "Choose a longer period to see earlier clicks."}
          </p>
        </div>
      ) : (
        <>
          <div className="mt-6 rounded-lg border bg-card p-3 sm:p-5">
            <TrailChart series={stats.series} />
            <details className="mt-3">
              <summary className="inline-flex min-h-11 cursor-pointer items-center rounded-md px-2 text-muted-foreground underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring">
                Show as a table
              </summary>
              <div className="max-h-80 overflow-auto">
                <table className="w-full text-left tabular-nums">
                  <caption className="sr-only">Clicks and unique visitors per day</caption>
                  <thead>
                    <tr className="border-b">
                      <th scope="col" className="py-2 pr-4 font-semibold">Day</th>
                      <th scope="col" className="py-2 pr-4 text-right font-semibold">Clicks</th>
                      <th scope="col" className="py-2 text-right font-semibold">Visitors</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.series.toReversed().map((day) => (
                      <tr key={day.day} className="border-b last:border-0">
                        <th scope="row" className="py-2 pr-4 font-normal">
                          {dayName.format(new Date(day.day))}
                        </th>
                        <td className="py-2 pr-4 text-right">{number.format(day.clicks)}</td>
                        <td className="py-2 text-right">{number.format(day.visitors)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </div>
          <div className="mt-8 grid gap-8 sm:grid-cols-2 xl:grid-cols-3">
            <Shares title="Countries" shares={stats.countries} />
            <Shares title="Devices" shares={stats.devices} />
            <Shares title="Where from" shares={stats.referrers} />
          </div>
        </>
      )}
      <p className="mt-6 max-w-[70ch] text-sm text-muted-foreground">
        Bots and link previews are left out. A visitor is counted once a day, so someone who
        returns the next day counts again. Days follow UTC.
      </p>
    </section>
  );
}
