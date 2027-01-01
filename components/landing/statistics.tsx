import { Heading, More, Part, wrap } from "@/components/landing/parts";
import { panel } from "@/components/panel";
import { Breakdown, StatStrip, trend } from "@/components/stats";
import { TrailChart } from "@/components/trail-chart";
import { links, openDay, sum, toSeries, total } from "@/lib/landing/sample";
import { pages } from "@/lib/pages";
import { cn } from "cn";

/** Written out, because Tailwind reads class names from the source. */
const shown: Record<string, string> = {
  "kiln-shop": "group-has-[#stat-kiln-shop:checked]/stats:block",
  "open-day": "group-has-[#stat-open-day:checked]/stats:block",
  "book-a-class": "group-has-[#stat-book-a-class:checked]/stats:block",
};
const oneDecimal = new Intl.NumberFormat("en", { maximumFractionDigits: 1 });
const notes = [
  "Known bots and previews in chat apps are left out.",
  "Unique visitors are counted for each day. They are never added up to a number of people.",
  "You can download every click as a CSV file.",
];

/** The dashboard, drawn by the dashboard's own parts. The links are radio buttons, and CSS shows the numbers of one. */
export const Statistics = () => (
  <Part id="statistics" ground="white">
    <div className={wrap}>
      <Heading id="statistics" title="Know which poster worked.">
        Every link and every printed code has its own numbers. Choose one of Mira’s links.
      </Heading>
    </div>
    <figure className="mx-auto mt-10 w-full max-w-[84rem] px-2 sm:mt-14 sm:px-6">
      <div className="group/stats rounded-2xl border bg-muted p-2 shadow-float sm:p-3" data-enter="">
        <div className="grid gap-4 rounded-[1.375rem] border bg-background p-3 sm:gap-5 sm:p-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
          <fieldset className="min-w-0">
            <legend className="sr-only">Link</legend>
            <div className="flex flex-col gap-1.5">
              {links.map(({ name, destination, ...link }) => (
                <label
                  key={name}
                  className="relative flex min-h-16 cursor-pointer items-center gap-3 rounded-xl border border-transparent px-4 py-2.5 transition-colors duration-150 hover:bg-accent has-checked:border-trail has-checked:bg-trail-tint has-focus-visible:ring-3 has-focus-visible:ring-ring/60"
                >
                  <input type="radio" name="stat" id={`stat-${name}`} defaultChecked={name === openDay.name} autoComplete="off" className="sr-only" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">/{name}</span>
                    <span className="block truncate text-sm text-muted-foreground">{destination}</span>
                  </span>
                  <strong className="font-semibold tabular-nums">{total({ name, destination, ...link })}</strong>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="min-w-0">
            {links.map((link) => {
              const series = toSeries(link.days);
              const clicks = total(link);
              const active = series.filter((day) => day.clicks > 0);
              const week = sum(link.days.slice(-7));
              return (
                <div key={link.name} className={cn("hidden space-y-4 sm:space-y-5", shown[link.name])}>
                  <StatStrip
                    stats={[
                      { label: "Clicks", value: String(clicks), note: "Last 30 days" },
                      { label: "Last 7 days", value: String(week), note: trend(week, sum(link.days.slice(-14, -7)), 7) },
                      { label: "Daily unique visitors", value: oneDecimal.format(sum(active.map((day) => day.visitors)) / active.length), note: "Average of days with clicks" },
                      { label: "Bot visits", value: String(link.bots), note: "Not part of clicks" },
                    ]}
                  />
                  <div className={cn(panel, "p-4 sm:p-6")}>
                    <TrailChart series={series} className="h-40 sm:h-52" />
                  </div>
                  <div className="grid gap-4 md:grid-cols-3">
                    <Breakdown title="Regions" shares={[...link.places]} total={clicks} />
                    <Breakdown title="Devices" shares={[...link.devices]} total={clicks} />
                    <Breakdown title="Came from" shares={[...link.sources]} total={clicks} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <figcaption className="mt-4 text-center text-sm text-muted-foreground">Sample data</figcaption>
    </figure>
    <div className={cn(wrap, "mt-12")}>
      <ul className="grid gap-x-12 gap-y-5 md:grid-cols-[1fr_1.3fr_0.9fr]">
        {notes.map((note) => (
          <li key={note} className="text-lg text-pretty">
            {note}
          </li>
        ))}
      </ul>
      <More href={pages.clicks.path} className="mt-6">
        {pages.clicks.label}
      </More>
    </div>
  </Part>
);
