"use client";

import {
  Area,
  CartesianGrid,
  Line,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  ComposedChart,
} from "recharts";
import type { Day } from "@/lib/stats/series";

const shortDay = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", timeZone: "UTC" });
const longDay = new Intl.DateTimeFormat("en", { dateStyle: "full", timeZone: "UTC" });
const number = new Intl.NumberFormat("en");
const axis = { fill: "var(--muted-foreground)", fontSize: 13 };

function DayTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: readonly { payload?: Day }[];
}) {
  const day = active ? payload?.[0]?.payload : undefined;
  if (!day) return null;
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-popover-foreground shadow-sm">
      <p className="font-semibold">{longDay.format(new Date(day.day))}</p>
      <p className="tabular-nums">Clicks {number.format(day.clicks)}</p>
      <p className="tabular-nums">Unique visitors {number.format(day.visitors)}</p>
    </div>
  );
}

/** Painted marker standing on the busiest day. */
function PeakMarker({ cx, cy }: { cx?: number; cy?: number }) {
  if (cx === undefined || cy === undefined) return <g />;
  return (
    <rect
      x={cx - 5}
      y={cy - 24}
      width={10}
      height={20}
      rx={2}
      fill="var(--marker)"
      stroke="var(--card)"
      strokeWidth={2}
    />
  );
}

/** Clicks drawn as an elevation profile, with visitors as a line inside it. */
export function TrailChart({ series }: { series: Day[] }) {
  const peak = series.reduce((best, day) => (day.clicks > best.clicks ? day : best), series[0]);

  return (
    <div aria-hidden="true" className="h-64 sm:h-80">
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 640, height: 288 }}>
        <ComposedChart
          data={series}
          accessibilityLayer={false}
          margin={{ top: 32, right: 12, bottom: 0, left: 0 }}
        >
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis
            dataKey="day"
            tickFormatter={(day: string) => shortDay.format(new Date(day))}
            tick={axis}
            tickLine={false}
            axisLine={{ stroke: "var(--input)" }}
            minTickGap={32}
            tickMargin={8}
          />
          <YAxis
            allowDecimals={false}
            tickFormatter={(value: number) => number.format(value)}
            tick={axis}
            tickLine={false}
            axisLine={false}
            width={40}
          />
          <Tooltip
            content={DayTooltip}
            cursor={{ stroke: "var(--muted-foreground)" }}
            isAnimationActive={false}
          />
          <Area
            dataKey="clicks"
            type="linear"
            stroke="var(--trail)"
            strokeWidth={2}
            fill="var(--trail)"
            fillOpacity={1}
            activeDot={false}
            isAnimationActive={false}
          />
          <Line
            dataKey="visitors"
            type="linear"
            stroke="var(--trail-line)"
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4, stroke: "var(--card)", strokeWidth: 2 }}
            isAnimationActive={false}
          />
          <ReferenceDot x={peak.day} y={peak.clicks} shape={PeakMarker} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
