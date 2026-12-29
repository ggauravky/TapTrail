import { CalendarClock, KeyRound, MousePointerClick, Power } from "lucide-react";
import { QrShowcase, type ShowStyle, type ShowTemplate } from "@/components/qr-showcase";
import { TrailMarker } from "@/components/trail-marker";
import { presets } from "@/lib/qr/design";
import { drawQr } from "@/lib/qr/draw";
import { toSvg } from "@/lib/qr/svg";
import { cn } from "cn";

// A real link, so visitors who type it or scan the code end up at a real page.
const NAME = "gaurav-portfolio";
/** They add up to the 42 clicks below. */
const WEEK = [4, 6, 5, 9, 3, 7, 8];
const total = WEEK.reduce((sum, clicks) => sum + clicks, 0);

function Card({ title, text, className, children }: { title: string; text: string; className?: string; children: React.ReactNode }) {
  return (
    <li className={cn("flex min-w-0 flex-col gap-7 rounded-2xl border bg-card p-5 shadow-card sm:p-8", className)}>
      <div>
        <h3 className="text-2xl font-semibold tracking-tight">{title}</h3>
        <p className="mt-2 max-w-[50ch] text-pretty text-muted-foreground">{text}</p>
      </div>
      <div className="flex flex-1 flex-col justify-end">{children}</div>
    </li>
  );
}

const Ask = ({ lang, children }: { lang?: string; children: React.ReactNode }) => (
  <p className="ml-auto w-fit max-w-[85%] rounded-3xl rounded-br-md bg-primary px-4.5 py-2.5 text-primary-foreground">
    <span className="sr-only">You: </span>
    <span lang={lang}>{children}</span>
  </p>
);
const Reply = ({ children }: { children: React.ReactNode }) => (
  <div className="flex w-fit max-w-[92%] items-center gap-4 rounded-3xl rounded-bl-md bg-muted px-4.5 py-3">
    <span className="sr-only">Assistant: </span>
    {children}
  </div>
);
const Said = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <p className="min-w-0">
    <span className="block font-semibold wrap-anywhere">{title}</span>
    <span className="block text-sm text-muted-foreground">{children}</span>
  </p>
);

/** The answers hold only what the tools in lib/mcp/tools.ts return. */
const Chat = ({ host }: { host: string }) => (
  <div className="space-y-3">
    <Ask>Shorten this, it’s my portfolio: gaurav.example/work</Ask>
    <Reply>
      <Said title={`${host}/${NAME}`}>Leads to gaurav.example/work</Said>
    </Reply>
    <Ask>How many clicks this week?</Ask>
    <Reply>
      <Said title={`${total} clicks`}>31 in the 7 days before</Said>
      <span aria-hidden="true" className="flex h-10 shrink-0 items-end gap-1">
        {WEEK.map((clicks, day) => (
          <span key={day} className="w-2 rounded-t-[2px] bg-trail" style={{ height: `${(clicks / Math.max(...WEEK)) * 100}%` }} />
        ))}
      </span>
    </Reply>
    <Ask lang="hi-Latn">Ab ye link band kar do</Ask>
    <Reply>
      <Power aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
      <Said title="The link is off">Nothing is deleted. You can turn it on again.</Said>
    </Reply>
  </div>
);

const names = [
  { from: "“It’s my portfolio”", to: "portfolio" },
  { from: "github.com/ann/recipe-app", to: "recipe-app" },
  { from: "“Name it open-day”", to: "open-day" },
];
const Names = () => (
  <ul className="space-y-2.5">
    {names.map(({ from, to }) => (
      <li key={to} className="rounded-xl border px-4 py-3">
        <span className="block text-sm text-muted-foreground wrap-anywhere">{from}</span>
        <span className="mt-1 flex items-center gap-2.5 text-lg font-semibold">
          <TrailMarker className="h-4 w-2" />/{to}
        </span>
      </li>
    ))}
  </ul>
);

const choice =
  "flex min-h-11 cursor-pointer items-center justify-center rounded-full px-4 font-medium text-muted-foreground transition-colors duration-150 has-checked:bg-card has-checked:text-foreground has-checked:shadow-card has-focus-visible:ring-3 has-focus-visible:ring-ring/60 dark:has-checked:bg-accent";
/** Radio buttons and CSS: the address changes, the code does not. */
const Editable = ({ origin, host }: { origin: string; host: string }) => (
  <div className="group/lead flex flex-col items-center gap-5 text-center">
    <div
      role="img"
      aria-label={`QR code that opens ${host}/${NAME}`}
      className="size-40 rounded-xl border bg-white p-2 [&>svg]:size-full"
      dangerouslySetInnerHTML={{ __html: toSvg(drawQr(`${origin}/${NAME}`, presets[1].design), null) }}
    />
    <p>
      <span className="block text-sm text-muted-foreground">This code leads to</span>
      <span className="hidden font-semibold group-has-[#lead-old:checked]/lead:block">gaurav.example/2025</span>
      <span className="hidden font-semibold group-has-[#lead-new:checked]/lead:block">gaurav.example/2026</span>
    </p>
    <fieldset className="grid w-full max-w-72 grid-cols-2 gap-1 rounded-full bg-muted p-1">
      <legend className="sr-only">Example address</legend>
      <label className={choice}>
        <input type="radio" name="lead" id="lead-old" defaultChecked className="sr-only" />
        Old site
      </label>
      <label className={choice}>
        <input type="radio" name="lead" id="lead-new" className="sr-only" />
        New site
      </label>
    </fieldset>
  </div>
);

// Both lists add up to the 269 clicks of the same link.
const parts = [
  { title: "Regions", rows: [["Karnataka", 118], ["Maharashtra", 87], ["Bavaria", 64]] },
  { title: "Came from", rows: [["instagram.com", 131], ["Direct or unknown", 96], ["wa.me", 42]] },
] as const;
const Shares = () => (
  <div>
    <div className="grid gap-6 sm:grid-cols-2 sm:gap-8">
      {parts.map(({ title, rows }) => (
        <div key={title}>
          <h4 className="font-medium">{title}</h4>
          <ul className="mt-2 space-y-1">
            {rows.map(([name, count]) => (
              <li key={name} className="relative flex h-10 items-center justify-between overflow-hidden rounded-md px-3">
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
  </div>
);

const limits = [
  { Icon: KeyRound, title: "Password", text: "Asked before the link opens" },
  { Icon: CalendarClock, title: "End date", text: "The link stops by itself" },
  { Icon: MousePointerClick, title: "Click limit", text: "It stops after as many clicks as you allow" },
];
const Limits = () => (
  <ul className="divide-y rounded-xl border">
    {limits.map(({ Icon, title, text }) => (
      <li key={title} className="flex items-center gap-4 px-4 py-3.5">
        <Icon aria-hidden="true" className="size-5 shrink-0 text-trail" />
        <span>
          <span className="block font-semibold">{title}</span>
          <span className="block text-sm text-pretty text-muted-foreground">{text}</span>
        </span>
      </li>
    ))}
  </ul>
);

export function LandingFeatures({ origin, host, styles, templates }: { origin: string; host: string; styles: ShowStyle[]; templates: ShowTemplate[] }) {
  return (
    <ul className="mt-10 grid gap-4 sm:mt-14 sm:gap-5 lg:grid-cols-12">
      <Card className="lg:col-span-7" title="Ask in your own words" text="Make, find and check links from your AI assistant. Hinglish and typos are fine.">
        <Chat host={host} />
      </Card>
      <Card className="lg:col-span-5" title="Names people can read" text="Say what a link is, and it gets a short name. If a name you choose is taken, you get free ones to pick from.">
        <Names />
      </Card>
      <Card className="lg:col-span-5" title="Printed codes you can still change" text="Give the link a new address, and every printed code follows. Try it.">
        <Editable origin={origin} host={host} />
      </Card>
      <Card className="lg:col-span-7" title="Posters, ready to print" text="Put the code on a poster, a table stand or a card, with your own words and logo.">
        <QrShowcase styles={styles} templates={templates} target={origin} />
      </Card>
      <Card className="lg:col-span-7" title="Clicks, without the noise" text="See the days, places, devices and sites your clicks come from. Known bots and chat previews are left out.">
        <Shares />
      </Card>
      <Card className="lg:col-span-5" title="Links that close" text="Decide who gets in, and for how long.">
        <Limits />
      </Card>
    </ul>
  );
}
