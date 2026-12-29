import { Plus, QrCode } from "lucide-react";
import { LogoMark } from "@/components/logo-mark";
import { StatStrip } from "@/components/stats";
import { TrailChart } from "@/components/trail-chart";
import { TrailMarker } from "@/components/trail-marker";

const DAYS = [6, 9, 7, 12, 10, 4, 5, 11, 14, 13, 18, 9, 7, 15, 17, 21, 16, 12, 19, 24, 20, 13, 11, 17, 22, 19, 26, 15, 12, 18];
const series = DAYS.map((clicks, index) => ({
  day: `2026-11-${String(index + 1).padStart(2, "0")}`,
  clicks,
  visitors: Math.ceil(clicks * 0.7),
}));
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/** Their clicks add up to those of the chart. */
const links = [
  { name: "our-menu", to: "cafe.example/menus/spring", clicks: 241 },
  { name: "open-day", to: "studio.example/open-day", clicks: 117 },
  { name: "my-work", to: "portfolio.example/work", clicks: 64 },
];

/** The dashboard, drawn by the dashboard's own parts. A picture: nothing in it can be pressed. */
export function LandingProduct() {
  return (
    <figure>
      <div className="rounded-2xl border bg-muted/60 p-1.5 shadow-float sm:rounded-[2rem] sm:p-3">
        <div inert className="overflow-hidden rounded-xl border bg-background text-left sm:rounded-[1.375rem]">
          <div className="flex h-14 items-center gap-2 border-b px-4 sm:px-5">
            <LogoMark className="size-6" />
            <span className="font-semibold tracking-tight">TapTrail</span>
            <span className="ml-3 hidden items-center text-sm font-medium text-muted-foreground md:flex">
              <span className="rounded-full bg-accent px-3 py-1.5 text-foreground">Dashboard</span>
              <span className="px-3">Links</span>
              <span className="px-3">Analytics</span>
              <span className="px-3">Assistants</span>
            </span>
            <span className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-3.5 text-sm font-medium text-primary-foreground">
              <Plus aria-hidden="true" className="size-4" />
              New link
            </span>
          </div>
          <div className="space-y-4 p-3 sm:space-y-5 sm:p-6">
            <StatStrip
              stats={[
                { label: "Clicks", value: String(sum(DAYS)), note: "Last 30 days" },
                { label: "Daily unique visitors", value: String(Math.round(sum(series.map((day) => day.visitors)) / DAYS.length)), note: "Average of days with clicks" },
                { label: "Bot visits", value: "96", note: "Not part of clicks" },
                { label: "Top link", value: links[0].name, note: `${links[0].clicks} clicks` },
              ]}
            />
            <div className="grid gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
              <div className="rounded-xl border bg-card p-4 sm:p-5">
                <TrailChart series={series} className="h-36 sm:h-44" />
              </div>
              <ul className="divide-y rounded-xl border bg-card">
                {links.map(({ name, to, clicks }) => (
                  <li key={name} className="flex items-center gap-3.5 px-4 py-3.5 sm:px-5 lg:py-5">
                    <TrailMarker />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{name}</span>
                      <span className="block truncate text-sm text-muted-foreground">{to}</span>
                    </span>
                    <span className="text-sm tabular-nums">
                      <strong className="font-semibold">{clicks}</strong> clicks
                    </span>
                    <span className="grid size-9 place-items-center rounded-full border max-sm:hidden">
                      <QrCode aria-hidden="true" className="size-4" />
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
      <figcaption className="mt-4 text-center text-sm text-muted-foreground">The TapTrail dashboard with sample data</figcaption>
    </figure>
  );
}
