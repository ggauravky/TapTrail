"use client";

import { useState } from "react";
import { axisTicks, toBars, type Bar, type Day } from "@/lib/stats/series";
import { cn } from "cn";

const number = new Intl.NumberFormat("en");
const format = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en", { ...options, timeZone: "UTC" });
const short = format({ day: "numeric", month: "short" });
const long = format({ weekday: "short", day: "numeric", month: "short" });

const dayName = (bar: Bar) =>
  bar.from === bar.to
    ? long.format(new Date(bar.from))
    : `${short.format(new Date(bar.from))} to ${short.format(new Date(bar.to))}`;

const swatch = " h-3 w-1.5 rounded-[2px]";

/**
 * Each bar is a day (or week): visitors in the strong colour, their repeat
 * clicks above it. Quiet days leave a dot, so one click still reads as a trail.
 */
/** What the two parts of a bar stand for: visitors and repeat clicks, calls of assistants that worked or did not, or clicks or requests alone. */
export type ChartKind = "clicks" | "calls" | "total" | "requests";

export function TrailChart({ series, className, kind = "clicks" }: { series: Day[]; className?: string; kind?: ChartKind }) {
  const [active, setActive] = useState<number | null>(null);
  const bars = toBars(series);
  const weekly = bars[bars.length - 1].from !== bars[bars.length - 1].to;
  const highest = Math.max(...bars.map((bar) => bar.clicks));
  const ticks = axisTicks(highest);
  const top = ticks[ticks.length - 1];
  const peak = highest > 0 ? bars.findIndex((bar) => bar.clicks === highest) : -1;
  const labelEvery = Math.ceil(bars.length / 7);
  const centre = (index: number) => ((index + 0.5) / bars.length) * 100;
  const shown = active === null ? null : bars[active];

  return (
    <figure>
      <figcaption className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted-foreground">
        <span className="flex items-center gap-2">
          <span aria-hidden="true" className={cn(swatch, "bg-trail")} />
          {kind === "total" ? "Clicks" : kind === "requests" ? "Requests" : kind === "calls" ? "Worked" : weekly ? "Daily unique visitors, added up" : "Unique visitors"}
        </span>
        {kind === "total" || kind === "requests" ? null : (
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className={cn(swatch, "bg-trail-soft")} />
            {kind === "calls" ? "Not done" : "Repeat clicks"}
          </span>
        )}
        {peak >= 0 ? (
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className={cn(swatch, "bg-foreground")} />
            {bars[peak].from === bars[peak].to ? "Busiest day" : "Busiest week"}
          </span>
        ) : null}
      </figcaption>

      <div aria-hidden="true" className="mt-6 flex text-sm text-muted-foreground tabular-nums">
        <div className={cn("relative w-9 shrink-0", className ?? "h-52")}>
          {ticks.map((tick) => (
            <span
              key={tick}
              className="absolute right-3 translate-y-1/2 leading-none"
              style={{ bottom: `${(tick / top) * 100}%` }}
            >
              {number.format(tick)}
            </span>
          ))}
        </div>

        <div className="min-w-0 flex-1">
          <div
            className={cn("relative", className ?? "h-52")}
            onPointerLeave={() => setActive(null)}
          >
            {ticks.map((tick) => (
              <span
                key={tick}
                className={cn("absolute inset-x-0 border-t", tick === 0 && "border-input")}
                style={{ bottom: `${(tick / top) * 100}%` }}
              />
            ))}

            <div className="absolute inset-0 flex">
              {bars.map((bar, index) => (
                <div
                  key={bar.from}
                  onPointerEnter={() => setActive(index)}
                  onPointerDown={() => setActive(index)}
                  className={cn(
                    "relative flex h-full flex-1 items-end justify-center rounded-t-md transition-colors duration-100",
                    index === active && "bg-foreground/7",
                  )}
                >
                  {bar.clicks === 0 ? (
                    <span className="mb-1.5 size-1 rounded-full bg-input" />
                  ) : (
                    <span
                      className="relative flex w-[62%] max-w-9 min-w-1 animate-grow origin-bottom flex-col justify-end gap-px"
                      style={{
                        height: `${(bar.clicks / top) * 100}%`,
                        animationDelay: `${Math.round((index / bars.length) * 180)}ms`,
                      }}
                    >
                      {index === peak ? (
                        <span className="absolute -top-5 left-1/2 h-3.5 w-1.75 -translate-x-1/2 rounded-[2px] bg-foreground" />
                      ) : null}
                      {bar.clicks > bar.visitors ? (
                        <span
                          className="min-h-0.5 rounded-t-[3px] bg-trail-soft"
                          style={{ flexGrow: bar.clicks - bar.visitors, flexBasis: 0 }}
                        />
                      ) : null}
                      <span
                        className={cn("min-h-0.5 bg-trail", bar.clicks <= bar.visitors && "rounded-t-[3px]")}
                        style={{ flexGrow: Math.max(bar.visitors, 0.01), flexBasis: 0 }}
                      />
                    </span>
                  )}
                </div>
              ))}
            </div>

            {shown && active !== null ? (
              <div
                className="pointer-events-none absolute -top-3 z-10 w-max rounded-lg border bg-popover px-3 py-2 text-popover-foreground shadow-float"
                style={{ left: `${centre(active)}%`, transform: `translate(-${centre(active)}%, -50%)` }}
              >
                <p className="font-semibold">{dayName(shown)}</p>
                {kind === "calls" ? (
                  <p className="text-muted-foreground">
                    {number.format(shown.clicks)} {shown.clicks === 1 ? "call" : "calls"},{" "}
                    {number.format(shown.clicks - shown.visitors)} not done
                  </p>
                ) : kind === "total" ? (
                  <p className="text-muted-foreground">{number.format(shown.clicks)} {shown.clicks === 1 ? "click" : "clicks"}</p>
                ) : (
                <p className="text-muted-foreground">
                  {number.format(shown.clicks)} {shown.clicks === 1 ? "click" : "clicks"} from{" "}
                  {number.format(shown.visitors)}{" "}
                  {shown.from === shown.to
                    ? shown.visitors === 1 ? "visitor" : "visitors"
                    : "daily visitors, added up"}
                </p>
                )}
              </div>
            ) : null}
          </div>

          <div className="relative mt-2 h-5">
            {bars.map((bar, index) => {
              // Counted from the newest bar, so today is always labelled.
              const step = bars.length - 1 - index;
              return step % labelEvery === 0 ? (
                <span
                  key={bar.from}
                  className={cn(
                    "absolute whitespace-nowrap",
                    (step / labelEvery) % 2 === 1 && "hidden sm:block",
                  )}
                  style={{ left: `${centre(index)}%`, transform: `translateX(-${centre(index)}%)` }}
                >
                  {short.format(new Date(bar.to))}
                </span>
              ) : null;
            })}
          </div>
        </div>
      </div>
    </figure>
  );
}
