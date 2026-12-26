import { CalendarClock, ImageIcon, Pencil, Power } from "lucide-react";
import { LazyArt } from "@/components/lazy-art";
import { TrailChart } from "@/components/trail-chart";
import { TrailMarker } from "@/components/trail-marker";
import { templates, type Template } from "@/lib/posters/content";
import { pageOf } from "@/lib/posters/scene";
import { presets } from "@/lib/qr/design";
import { drawQr } from "@/lib/qr/draw";
import { toSvg } from "@/lib/qr/svg";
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

/** A design as it comes out of the studio, with the texts of its template. */
const Sheet = ({ template, target, className }: { template: Template; target: string; className?: string }) => (
  <LazyArt
    className={className}
    target={target}
    ratio={posterRatio(template)}
    art={{ kind: "poster", template, content: templates[template].sample, label: `Sample: ${templates[template].name}` }}
  />
);

export function LandingFeatures({ target, images }: { target: string; images: boolean }) {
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
            <span>
              <CalendarClock />
              Set an end date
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
          {parts.map(({ title, rows }) => (
            <div key={title}>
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

      <li className="grid min-w-0 items-center gap-8 rounded-2xl border bg-card p-5 shadow-card sm:grid-cols-[1fr_auto] sm:p-8 lg:col-span-6">
        <Text title="QR codes in your style">
          Pick shapes and colours and add your logo. TapTrail reads every code back before you download it as PNG, SVG or
          PDF.
        </Text>
        <div
          role="img"
          aria-label="QR code that opens TapTrail"
          className="size-52 justify-self-center overflow-hidden rounded-xl border bg-white p-1.5 [&>svg]:size-full"
          dangerouslySetInnerHTML={{ __html: toSvg(drawQr(target, presets[1].design), null) }}
        />
      </li>

      <li className="grid min-w-0 items-center gap-8 overflow-hidden rounded-2xl bg-trail-tint p-5 sm:grid-cols-[1fr_auto] sm:p-8 lg:col-span-6">
        <Text title="Posters ready to print">
          Seven templates, from an A3 poster to stickers. Change the words, and download a PDF in real size.
        </Text>
        <div className="relative h-52 w-60 justify-self-center">
          <Sheet template="flyer" target={target} className="absolute top-1 left-1 w-32 -rotate-6" />
          <Sheet template="post" target={target} className="absolute top-4 right-0 w-36 rotate-3" />
        </div>
      </li>
    </ul>
  );
}
