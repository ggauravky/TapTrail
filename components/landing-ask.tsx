import { Check, X } from "lucide-react";
import Link from "next/link";
import { Command } from "@/components/command";
import { TrailMarker } from "@/components/trail-marker";
import { buttonVariants } from "@/components/ui/button";
import { CLAUDE_APP_TESTED, commandFor } from "@/lib/keys/connect";
import { cn } from "cn";

type Step = [title: string, text: string];

/** Three marks with the path between them, across on wide screens and down on phones. */
function Steps({ steps }: { steps: Step[] }) {
  return (
    <ol className="grid gap-8 md:grid-cols-3 md:gap-0">
      {steps.map(([title, text], index) => (
        <li key={title} className="relative flex gap-5 md:block md:pr-10">
          {index < steps.length - 1 ? (
            <span
              aria-hidden="true"
              className="absolute top-14 -bottom-6 left-[0.6875rem] border-l-2 border-dashed border-input md:top-[1.3125rem] md:right-3 md:bottom-auto md:left-10 md:border-t-2 md:border-l-0"
            />
          ) : null}
          <TrailMarker className="h-11 w-5.5 rounded-[4px]" />
          <div>
            <h3 className="text-2xl font-bold tracking-tight md:mt-6">{title}</h3>
            <p className="mt-1.5 max-w-[34ch] text-lg text-pretty text-muted-foreground">{text}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

const key: Step = ["Make a key", "Sign in, open Assistants, and give the key a name, such as the device it is for."];
const code: Step[] = [
  key,
  ["Run one command", "TapTrail shows it with your key already in it. Paste it into your terminal."],
  ["Ask", "Start Claude Code and write what you want. Type /mcp if you want to see that TapTrail is connected."],
];
const app: Step[] = [
  key,
  ["Add a connector", "In Connectors, add a custom connector with the address below. Choose “API key” and send it as “Authorization: Bearer”."],
  ["Ask", "Start a new chat and write what you want."],
];

const tab =
  "flex min-h-12 cursor-pointer items-center justify-center rounded-lg px-5 pt-[0.15em] font-semibold text-muted-foreground transition-colors duration-150 has-checked:bg-card has-checked:text-foreground has-checked:shadow-card has-focus-visible:ring-3 has-focus-visible:ring-ring/60";

/** The tabs are radio buttons and CSS, so they work before any script has loaded. */
export function ConnectSteps({ endpoint }: { endpoint: string }) {
  const command = <Command text={commandFor(endpoint)} label="Terminal" what="Copy command" />;
  const start = (
    <Link href="/dashboard/assistants" prefetch={false} className={buttonVariants({ size: "lg", className: "w-full px-7 text-lg sm:w-auto" })}>
      Make a key
    </Link>
  );
  if (!CLAUDE_APP_TESTED) {
    return (
      <div className="mt-10 space-y-10 lg:mt-14 lg:space-y-12">
        <Steps steps={code} />
        <div className="space-y-6">
          {command}
          {start}
        </div>
      </div>
    );
  }
  return (
    <div className="group/connect mt-10">
      <fieldset className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1 sm:inline-grid">
        <legend className="sr-only">Your app</legend>
        <label className={tab}>
          <input type="radio" name="connect" id="connect-code" defaultChecked className="sr-only" />
          Claude Code
        </label>
        <label className={tab}>
          <input type="radio" name="connect" id="connect-app" className="sr-only" />
          Claude app
        </label>
      </fieldset>
      <div className="mt-10 hidden space-y-10 group-has-[#connect-code:checked]/connect:block">
        <Steps steps={code} />
        {command}
        {start}
      </div>
      <div className="mt-10 hidden space-y-10 group-has-[#connect-app:checked]/connect:block">
        <Steps steps={app} />
        <Command text={endpoint} label="Server address" what="Copy address" />
        {start}
      </div>
    </div>
  );
}

const asks: { ask: string; lang?: string; gets: string }[] = [
  { ask: "Shorten these three links", gets: "Up to 10 links in one message, each with its own result." },
  { ask: "Name it open-day", gets: "Exactly that name. If it is taken, you hear about it and get free names to choose from." },
  { ask: "Mera portfolio wala link do", lang: "hi-Latn", gets: "It searches the names, addresses and tags of your own links. If several fit, it asks which one." },
  { ask: "How many clicks this month?", gets: "Clicks for the last 7, 30 or 90 days, next to the days before. Bots are left out." },
  { ask: "Make a QR code for the menu", gets: "A black and white PNG, ready to print. Colours and your logo are in the QR studio." },
  { ask: "Turn off the old event link", gets: "It stops for every visitor, also on printed codes. Ask again to turn it back on." },
];

/** Each request is an arm of the signpost that points at what comes back. */
export function AskList() {
  return (
    <ul className="mt-10 divide-y border-y lg:mt-14">
      {asks.map(({ ask, lang, gets }) => (
        <li key={ask} className="grid items-center gap-x-10 gap-y-2 py-4 sm:gap-y-3 sm:py-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <p
            lang={lang}
            className="w-fit max-w-full rounded-l-lg bg-sign py-3 pr-12 pl-4 text-xl leading-snug font-bold tracking-tight text-white [clip-path:polygon(0_0,calc(100%-1.5rem)_0,100%_50%,calc(100%-1.5rem)_100%,0_100%)] sm:py-3.5 sm:pl-6 sm:text-2xl"
          >
            <span className="block pt-[0.15em]">{ask}</span>
          </p>
          <p className="max-w-[52ch] text-lg text-pretty text-muted-foreground">{gets}</p>
        </li>
      ))}
    </ul>
  );
}

const can = ["Make short links, up to 100 a day", "Search your links and read their clicks", "Make QR codes", "Turn a link off, and on again"];
const cannot = ["Delete a link", "Change where a link leads", "Read or change a link’s password", "See anyone else’s links"];

function Rules({ title, items, yes = false }: { title: string; items: string[]; yes?: boolean }) {
  const Icon = yes ? Check : X;
  return (
    <div className={cn("rounded-xl p-5 sm:p-8", yes ? "bg-white text-[#15201a] dark:bg-[#e8eeea]" : "border-2 border-white/60")}>
      <h3 className="text-2xl font-bold tracking-tight">{title}</h3>
      <ul className="mt-4 space-y-3 text-lg">
        {items.map((item) => (
          <li key={item} className="flex gap-3">
            <Icon aria-hidden="true" className="mt-0.5 size-6 shrink-0" strokeWidth={2.25} />
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** `checked` is true when new addresses are compared with Google's list of unsafe ones. */
export function AskSafety({ checked, guide }: { checked: boolean; guide: string }) {
  const facts: Step[] = [
    ["One key for each device", "Revoke a key, and it stops working at once. Your other keys carry on."],
    ["Shown only once", "TapTrail stores a scrambled version of the key, so nobody can read it back. Not even we can."],
    ...(checked ? [["Every address is checked", "New links are compared with Google’s list of dangerous sites, as on the website."] satisfies Step] : []),
  ];
  return (
    <>
      <div className="mt-10 grid gap-4 md:grid-cols-2 lg:mt-14 lg:gap-6">
        <Rules title="An assistant can" items={can} yes />
        <Rules title="It can never" items={cannot} />
      </div>
      <dl className="mt-10 grid gap-x-10 gap-y-6 md:grid-cols-3">
        {facts.map(([title, text]) => (
          <div key={title}>
            <dt className="text-xl font-bold tracking-tight">{title}</dt>
            <dd className="mt-1 max-w-[40ch] text-lg text-pretty text-white/90">{text}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-8 text-lg">
        <Link
          href={guide}
          prefetch={false}
          className="inline-flex min-h-11 items-center rounded-sm font-semibold underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-white"
        >
          Read the full guide for assistants
        </Link>
      </p>
    </>
  );
}
