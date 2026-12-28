import { CalendarClock, ImageIcon, KeyRound, MousePointerClick, Pencil, Power } from "lucide-react";
import Link from "next/link";
import { TrailChart } from "@/components/trail-chart";
import { TrailMarker } from "@/components/trail-marker";
import type { Template } from "@/lib/posters/content";
import { pageOf } from "@/lib/posters/scene";
import { cn } from "cn";

const sample = [6, 9, 7, 12, 10, 4, 5, 11, 14, 13, 18, 9, 7, 15, 17, 21, 16, 12, 19, 24, 20].map((clicks, index) => ({
  day: `2026-03-${String(index + 1).padStart(2, "0")}`,
  clicks,
  visitors: Math.ceil(clicks * 0.7),
}));

// They add up to the 269 clicks of the chart.
const parts = [
  { title: "Regions", rows: [["Karnataka", 118], ["Maharashtra", 87], ["Bavaria", 64]] },
  { title: "Browsers", rows: [["Chrome", 152], ["Safari", 74], ["Firefox", 43]] },
] as const;

const Text = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div>
    <h3 className="text-2xl font-bold tracking-tight sm:text-[1.75rem]">{title}</h3>
    <p className="mt-2 max-w-[52ch] text-lg text-pretty text-current/80">{children}</p>
  </div>
);

/** Width divided by height. Of the folded table stand, only the side in front is shown. */
export const posterRatio = (template: Template) =>
  pageOf(template).width / (pageOf(template).height / (template === "table" ? 2 : 1));

const controls = [
  { Icon: KeyRound, title: "Password", text: "Visitors enter it before the link opens." },
  { Icon: CalendarClock, title: "End date", text: "The link stops by itself at the time you set." },
  { Icon: MousePointerClick, title: "Click limit", text: "It stops after as many clicks as you allow." },
];

/** `guide` is the page about passwords and end dates. */
export function LandingFeatures({ images, guide }: { images: boolean; guide: string }) {
  return (
    <ul className="mt-10 grid gap-4 sm:mt-14 sm:gap-5 lg:grid-cols-12">
      <li className="contours flex min-w-0 flex-col justify-between gap-8 rounded-2xl bg-sign p-5 text-white sm:p-8 lg:col-span-5">
        <Text title="Short links with a name">
          Choose a name people can read and type, or take a random 7-character code. You can change where it leads later.
        </Text>
        <div aria-hidden="true" className="space-y-2.5">
          {["/open-day", "/our-menu", "/my-work"].map((name, index) => (
            <p
              key={name}
              className={cn(
                "flex h-14 items-center gap-3 rounded-lg bg-white px-4 text-xl font-bold text-[#15201a] dark:bg-[#e8eeea]",
                ["mr-[24%]", "mr-[12%]", ""][index],
              )}
            >
              <TrailMarker className="h-6 w-3" />
              <span className="pt-[0.2em]">{name}</span>
            </p>
          ))}
          <p className="flex flex-wrap gap-x-6 gap-y-2 pt-3 font-semibold [&_svg]:size-4.5 [&>span]:flex [&>span]:items-center [&>span]:gap-2">
            <span>
              <Pencil />
              Edit
            </span>
            <span>
              <Power />
              Turn off
            </span>
          </p>
        </div>
        {images ? (
          <p className="flex gap-3 border-t border-white/30 pt-5 text-lg text-pretty">
            <ImageIcon aria-hidden="true" className="mt-0.5 size-6 shrink-0" />
            No website? Upload a picture, and the short link shows it.
          </p>
        ) : null}
      </li>

      <li className="min-w-0 rounded-2xl border bg-card p-5 shadow-card sm:p-8 lg:col-span-7">
        <Text title="Clicks you can understand">
          See clicks and visitors by day, and where they come from: country, region, device, browser and app or site.
        </Text>
        <div className="mt-7">
          <TrailChart series={sample} className="h-40 sm:h-48" />
        </div>
        <div className="mt-7 grid gap-6 border-t pt-6 sm:grid-cols-2 sm:gap-8">
          {parts.map(({ title, rows }, index) => (
            <div key={title} className={index > 0 ? "max-sm:hidden" : undefined}>
              <h4 className="font-semibold">{title}</h4>
              <ul className="mt-2 space-y-1">
                {rows.map(([name, count]) => (
                  <li key={name} className="relative flex h-9 items-center justify-between overflow-hidden rounded-md px-3 pt-[0.15em]">
                    <span className="absolute inset-y-0 left-0 rounded-md bg-trail-tint" style={{ width: `${(count / rows[0][1]) * 100}%` }} />
                    <span className="relative">{name}</span>
                    <span className="relative font-semibold tabular-nums">{count}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="mt-4 text-sm text-muted-foreground">Sample data</p>
      </li>

      <li className="grid min-w-0 gap-x-10 gap-y-6 rounded-2xl border bg-card p-5 shadow-card sm:p-8 lg:col-span-12 lg:grid-cols-[1.1fr_2fr]">
        <div>
          <h3 className="text-2xl font-bold tracking-tight sm:text-[1.75rem]">Decide who gets in, and for how long</h3>
          <Link
            href={guide}
            prefetch={false}
            className="mt-2 inline-flex min-h-11 items-center rounded-sm text-lg font-semibold underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/60"
          >
            What visitors see
          </Link>
        </div>
        <dl className="grid gap-6 sm:grid-cols-3">
          {controls.map(({ Icon, title, text }) => (
            <div key={title}>
              <dt className="flex items-center gap-2.5 text-xl font-bold tracking-tight">
                <Icon aria-hidden="true" className="size-6 shrink-0 text-trail" strokeWidth={2} />
                {title}
              </dt>
              <dd className="mt-1.5 text-lg text-pretty text-muted-foreground">{text}</dd>
            </div>
          ))}
        </dl>
      </li>
    </ul>
  );
}
