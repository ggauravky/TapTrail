import { Bot, Check, Pencil, Power, X } from "lucide-react";
import { TrailChart } from "@/components/trail-chart";
import { TrailMarker } from "@/components/trail-marker";
import { cn } from "cn";

const Card = ({
  title,
  text,
  className,
  children,
}: {
  title: string;
  text: string;
  className?: string;
  children: React.ReactNode;
}) => (
  <li
    className={cn(
      "group flex min-w-0 reveal flex-col justify-between gap-7 rounded-2xl border bg-card p-5 shadow-card transition-[border-color,box-shadow] duration-200 hover:border-input hover:shadow-lift sm:p-7",
      className,
    )}
  >
    <div>
      <h3 className="text-xl font-bold tracking-tight">{title}</h3>
      <p className="mt-2 max-w-[52ch] text-pretty text-muted-foreground">{text}</p>
    </div>
    {children}
  </li>
);

const sample = [6, 9, 7, 12, 10, 4, 5, 11, 14, 13, 18, 9, 7, 15, 17, 21, 16, 12, 19, 24, 20].map(
  (clicks, index) => ({
    day: `2026-03-${String(index + 1).padStart(2, "0")}`,
    clicks,
    visitors: Math.ceil(clicks * 0.7),
  }),
);

const visits = [
  ["Phone in India", true],
  ["Search engine bot", false],
  ["Chat app preview", false],
  ["Laptop in Germany", true],
] as const;

const Marks = ({ items, kept }: { items: string[]; kept: boolean }) => {
  const Icon = kept ? Check : X;
  return (
    <ul className="space-y-2">
      {items.map((item) => (
        <li key={item} className="flex gap-2">
          <Icon
            aria-hidden="true"
            className={cn("mt-0.5 size-4.5 shrink-0", kept ? "text-trail" : "text-muted-foreground")}
          />
          {item}
        </li>
      ))}
    </ul>
  );
};

export function LandingFeatures({ host, qr }: { host: string; qr: string }) {
  return (
    <ul className="mt-10 grid grid-cols-1 gap-4 sm:mt-14 sm:gap-5 md:grid-cols-6">
      <Card
        className="md:col-span-6 lg:col-span-4"
        title="See the clicks behind a link"
        text="Clicks and unique visitors by day, with the country, device and site they came from. This chart shows sample data."
      >
        <TrailChart series={sample} className="h-44 sm:h-52" />
      </Card>
      <Card
        className="md:col-span-3 lg:col-span-2"
        title="A QR code for every link"
        text="Download it as PNG or SVG and print it. This one opens TapTrail."
      >
        <div
          role="img"
          aria-label={`QR code that opens ${host}`}
          className="size-48 self-center lg:size-60 overflow-hidden rounded-xl border bg-white p-1 transition-transform duration-300 ease-out-soft group-hover:-rotate-2 motion-reduce:transform-none [&>svg]:size-full"
          dangerouslySetInnerHTML={{ __html: qr }}
        />
      </Card>
      <Card
        className="md:col-span-3 lg:col-span-2"
        title="Short in one step"
        text="Paste an address and get a random 7-character code, ready to copy."
      >
        <div aria-hidden="true" className="rounded-lg bg-muted p-4">
          <p className="truncate text-sm text-muted-foreground">https://cafe.example/menus/2026/spring?ref=table</p>
          <p className="mt-2 flex items-center gap-2.5 truncate text-lg font-bold">
            <TrailMarker />
            <span className="pt-[0.2em]">/k7Rm2Xq</span>
          </p>
        </div>
      </Card>
      <Card
        className="md:col-span-3 lg:col-span-2"
        title="Or pick the name yourself"
        text="Choose an alias people can read, remember and type from a poster."
      >
        <ul aria-hidden="true" className="flex flex-wrap gap-2 font-bold">
          {["/spring-menu", "/open-day", "/my-portfolio"].map((name) => (
            <li key={name} className="flex h-10 items-center rounded-lg bg-sign px-3.5 pt-[0.2em] text-white">
              {name}
            </li>
          ))}
        </ul>
      </Card>
      <Card
        className="md:col-span-3 lg:col-span-2"
        title="Change it after sharing"
        text="Point the link somewhere new or turn it off. The address and its QR code stay the same."
      >
        <div aria-hidden="true" className="rounded-lg bg-muted p-4">
          <p className="truncate text-muted-foreground line-through">cafe.example/spring</p>
          <p className="truncate font-semibold">cafe.example/summer</p>
          <p className="mt-3 flex gap-5 text-sm font-semibold text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Pencil className="size-4" />
              Edit
            </span>
            <span className="flex items-center gap-1.5">
              <Power className="size-4" />
              Turn off
            </span>
          </p>
        </div>
      </Card>
      <Card
        className="md:col-span-6 lg:col-span-3"
        title="Only real clicks count"
        text="Known bots, chat previews and pages loaded in advance are left out of your numbers."
      >
        <ul aria-label="Example visits" className="divide-y rounded-lg border">
          {visits.map(([visit, counted]) => (
            <li key={visit} className="flex min-h-11 items-center gap-3 px-4">
              {counted ? (
                <TrailMarker className="h-4 w-2" />
              ) : (
                <Bot aria-hidden="true" className="-mx-1 size-4 text-muted-foreground" />
              )}
              <span className={cn("pt-[0.15em]", !counted && "text-muted-foreground")}>{visit}</span>
              <span className={cn("ml-auto pt-[0.15em] text-sm", counted ? "font-semibold" : "text-muted-foreground")}>
                {counted ? "Counted" : "Left out"}
              </span>
            </li>
          ))}
        </ul>
      </Card>
      <Card
        className="md:col-span-6 lg:col-span-3"
        title="People counted, not followed"
        text="Unique visitors are counted with a scrambled code that changes every day. Opening a short link sets no cookies."
      >
        <div className="grid gap-5 rounded-lg border p-4 min-[26rem]:grid-cols-2">
          <div>
            <h4 className="mb-2.5 font-semibold">Saved with a click</h4>
            <Marks kept items={["Time", "Country", "Kind of device", "Site it came from"]} />
          </div>
          <div>
            <h4 className="mb-2.5 font-semibold">Never saved</h4>
            <Marks kept={false} items={["IP address", "Name or email", "Exact page it came from"]} />
          </div>
        </div>
      </Card>
    </ul>
  );
}
