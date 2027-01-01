import { Check, Power, X } from "lucide-react";
import { LandingConnect } from "@/components/landing-connect";
import { Bars, Heading, More, Part, Sample, SampleCode, wrap } from "@/components/landing/parts";
import { siteUrl } from "@/lib/app-url";
import { clicksThisWeek, clicksWeekBefore, portfolio, week } from "@/lib/landing/sample";
import { appHost } from "@/lib/links/short-url";
import { pages } from "@/lib/pages";
import { NEW_LINKS_PER_DAY } from "@/lib/api/limits";
import { cn } from "cn";

const short = `${appHost()}/${portfolio.name}`;

const LinkCard = ({ off = false }: { off?: boolean }) => (
  <div>
    <p className="flex items-center gap-3 text-2xl font-bold tracking-tight sm:text-3xl">
      <span className={cn("h-7 w-3 rounded-[3px]", off ? "bg-input" : "bg-trail")} />/{portfolio.name}
    </p>
    <p className="mt-2 text-muted-foreground wrap-anywhere">{portfolio.destination}</p>
    <p className="mt-6 flex items-center gap-2.5 font-semibold">
      {off ? <Power aria-hidden="true" className="size-5 text-muted-foreground" /> : <Check aria-hidden="true" className="size-5 text-trail" />}
      {off ? "Off" : "On"}
    </p>
  </div>
);

/** The answers hold only what the tools in lib/mcp/tools.ts return. */
const talks: { id: string; /** Written out, because Tailwind reads class names from the source. */ shown: string; ask: string; lang?: string; answer: string; result: React.ReactNode }[] = [
  {
    id: "ask-make",
    shown: "group-has-[#ask-make:checked]/ask:block",
    ask: "Shorten this, it’s my portfolio",
    answer: `Done. ${short} leads to your portfolio.`,
    result: <LinkCard />,
  },
  {
    id: "ask-count",
    shown: "group-has-[#ask-count:checked]/ask:block",
    ask: "How many clicks this week?",
    answer: `${clicksThisWeek} clicks in the last 7 days. It was ${clicksWeekBefore} in the 7 days before.`,
    result: (
      <div>
        <p className="text-5xl font-bold tracking-tight">{clicksThisWeek}</p>
        <p className="mt-1 text-muted-foreground">clicks, {clicksWeekBefore} in the 7 days before</p>
        <Bars values={week} className="mt-6 h-28" />
      </div>
    ),
  },
  {
    id: "ask-code",
    shown: "group-has-[#ask-code:checked]/ask:block",
    ask: "Make a QR code for it",
    answer: "Here it is, in black and white. Colours and logos are on the TapTrail website.",
    result: (
      <div role="img" aria-label="QR code" className="mx-auto w-52 rounded-xl border bg-white p-5 text-black">
        <SampleCode />
      </div>
    ),
  },
  {
    id: "ask-off",
    shown: "group-has-[#ask-off:checked]/ask:block",
    ask: "Ab ye link band kar do",
    lang: "hi-Latn",
    answer: "Link band hai. Kuch delete nahi hua, aap ise phir se chalu kar sakte hain.",
    result: <LinkCard off />,
  },
];

export const CAN = [`Make short links, up to ${NEW_LINKS_PER_DAY} a day`, "Search your links and read their clicks", "Make QR codes", "Turn a link off, and on again"];
export const CANNOT = ["Delete a link", "Change where a link leads", "Read or change a link’s password", "See anyone else’s links"];

function Rules({ title, items, yes = false }: { title: string; items: string[]; yes?: boolean }) {
  const Icon = yes ? Check : X;
  return (
    <div>
      <h3 className="text-xl font-semibold tracking-tight">{title}</h3>
      <ul className="mt-4 space-y-3">
        {items.map((item) => (
          <li key={item} className="flex gap-3">
            <Icon aria-hidden="true" className={cn("mt-0.5 size-5 shrink-0", yes ? "text-trail" : "text-muted-foreground")} />
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

export const Ask = () => (
  <Part id="ask" ground="page">
    <div className={wrap}>
      <Heading id="ask" title="Or just ask.">
        Connect your AI assistant once. Then make, find and check links in your own words.
      </Heading>
      <div className="group/ask mt-10 sm:mt-14">
        <div className="grid overflow-hidden rounded-2xl border bg-card shadow-card lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]" data-enter="">
          <div className="flex min-w-0 flex-col p-5 sm:p-8">
            <div role="status" className="min-h-48 sm:min-h-44">
              {talks.map(({ id, shown, ask, lang, answer }) => (
                <div key={id} className={cn("hidden space-y-3 text-lg", shown)}>
                  <p className="ml-auto w-fit max-w-[85%] animate-rise rounded-3xl rounded-br-md bg-primary px-5 py-3 text-primary-foreground">
                    <span className="sr-only">You: </span>
                    <span lang={lang}>{ask}</span>
                  </p>
                  <p className="w-fit max-w-[88%] animate-rise rounded-3xl rounded-bl-md bg-muted px-5 py-3 text-pretty wrap-anywhere [animation-delay:250ms]">
                    <span className="sr-only">Assistant: </span>
                    <span lang={lang}>{answer}</span>
                  </p>
                </div>
              ))}
            </div>
            <fieldset className="mt-auto pt-8">
              <legend className="float-left mb-3 text-muted-foreground">Try another message</legend>
              <div className="clear-both flex flex-wrap gap-2">
                {talks.map(({ id, ask, lang }, index) => (
                  <label
                    key={id}
                    lang={lang}
                    className="relative flex min-h-11 cursor-pointer items-center rounded-full border px-4 py-2 font-medium transition-colors duration-150 hover:border-input has-checked:border-trail has-checked:bg-trail-tint has-focus-visible:ring-3 has-focus-visible:ring-ring/60"
                  >
                    <input type="radio" name="ask" id={id} defaultChecked={index === 0} autoComplete="off" className="sr-only" />
                    {ask}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
          <div className="flex min-h-80 flex-col justify-center border-t bg-muted/60 p-6 sm:p-10 lg:border-t-0 lg:border-l">
            {talks.map(({ id, shown, result }) => (
              <div key={id} className={cn("hidden", shown)}>
                <div className="animate-rise [animation-delay:400ms]">{result}</div>
              </div>
            ))}
          </div>
        </div>
        <Sample className="mt-3" />
      </div>

      <div id="connect" className="mt-20 scroll-mt-24 sm:mt-28">
        <div className="text-center">
          <h3 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">Connect it in three steps</h3>
          <p className="mt-3 text-lg text-muted-foreground">Choose your app. It takes a free TapTrail account.</p>
        </div>
        <LandingConnect endpoint={new URL("/api/mcp", siteUrl()).href} />
      </div>

      <div className="mt-20 grid gap-10 border-t pt-12 sm:mt-28 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_0.9fr] lg:gap-16">
        <Rules title="An assistant can" items={CAN} yes />
        <Rules title="It can never" items={CANNOT} />
        <p className="text-pretty text-muted-foreground sm:max-lg:col-span-2">
          You can disconnect an app at any time, and it loses access at once. Keys are shown only once: TapTrail keeps a scrambled
          version that nobody can read back.
        </p>
      </div>
      <div className="mt-6 flex flex-wrap gap-x-8">
        <More href={pages.mcp.path}>{pages.mcp.label}</More>
        <More href={pages.prompts.path}>{pages.prompts.label}</More>
      </div>
    </div>
  </Part>
);
