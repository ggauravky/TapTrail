import { Check, Lock } from "lucide-react";
import Link from "next/link";
import { HeroCode, HeroPause, HeroStage, HeroWord, PasteBox, type Code } from "@/components/landing/hero-stage";
import { appHost } from "@/lib/links/short-url";
import { siteUrl } from "@/lib/app-url";
import { clicksThisWeek, clicksWeekBefore, openDay, person, total, week } from "@/lib/landing/sample";
import { PLAIN } from "@/lib/qr/design";
import { drawQr, MARGIN } from "@/lib/qr/draw";
import { cn } from "cn";

const words = ["portfolio", "menu", "event", "shop", "résumé", "podcast"];
const heard = new Intl.ListFormat("en", { type: "disjunction" }).format(words);

// It leads to TapTrail itself, because nobody owns the sample address and somebody may scan it.
const { size, shapes } = drawQr(siteUrl().origin, PLAIN);
const sample: Code = { size: size - 2 * MARGIN, d: shapes.map(({ d }) => d).join(""), label: openDay.name };

type Place = {
  /** Sides of the stage, and the turn of the card. */
  at: { left?: string; right?: string; top: string; turn: string };
  /** How far it is from the centre, where it starts, and how far it leans in once an address is there. */
  from: [x: number, y: number];
  near: [x: number, y: number];
  seconds: number;
  /** The smallest window that has room for it. */
  show?: "tablet" | "wide" | "widest";
  face: string;
  content: React.ReactNode;
};

const cards: Place[] = [
  {
    at: { left: "36px", top: "44px", turn: "-4deg" },
    from: [330, 150],
    near: [18, 8],
    seconds: 5.5,
    face: "w-44 bg-card p-4 min-[1140px]:w-58",
    content: (
      <>
        <p className="flex items-center gap-2.5 text-[1.0625rem] font-bold">
          <span className="h-4.5 w-2 rounded-[2px] bg-trail" />/{openDay.name}
        </p>
        <p className="mt-0.5 truncate text-muted-foreground">{openDay.destination}</p>
        <p className="mt-3.5 text-3xl leading-none font-bold tracking-tight">
          {total(openDay)} <span className="text-sm font-medium tracking-normal text-muted-foreground">clicks</span>
        </p>
      </>
    ),
  },
  {
    at: { left: "8px", top: "214px", turn: "3deg" },
    from: [350, 40],
    near: [20, 0],
    seconds: 7,
    show: "wide",
    face: "w-69 bg-card p-3.5",
    content: (
      <>
        <p className="ml-auto w-max rounded-2xl rounded-br-[5px] bg-foreground px-3.5 py-2 text-background">How many clicks this week?</p>
        <p className="mt-2 w-max rounded-2xl rounded-bl-[5px] bg-accent px-3.5 py-2">
          <span className="block font-bold">{clicksThisWeek} clicks</span>
          <span className="text-muted-foreground">{clicksWeekBefore} in the 7 days before</span>
        </p>
      </>
    ),
  },
  {
    at: { left: "44px", top: "384px", turn: "-3deg" },
    from: [310, -90],
    near: [18, -6],
    seconds: 6.4,
    show: "wide",
    face: "w-62 bg-landing-night p-4 text-white",
    content: (
      <>
        <p className="font-semibold">API key</p>
        <p className="mt-2.5 rounded-lg bg-white/10 px-2.5 py-2 font-mono text-[0.8125rem]">tt_••••••••••4f2a</p>
        <p className="mt-2.5 text-landing-night-soft">Make links from your own code</p>
      </>
    ),
  },
  {
    at: { left: "120px", top: "566px", turn: "4deg" },
    from: [260, -240],
    near: [14, -12],
    seconds: 5.8,
    show: "wide",
    face: "w-48 bg-landing-sun p-4 text-landing-sun-ink",
    content: (
      <>
        <Lock className="size-6" />
        <p className="mt-5 text-[1.0625rem] font-bold">/class-photos</p>
        <p>Opens with a password</p>
      </>
    ),
  },
  {
    at: { right: "52px", top: "36px", turn: "4deg" },
    from: [-330, 160],
    near: [-18, 8],
    seconds: 6.8,
    show: "tablet",
    face: "w-51 bg-landing-green p-4 text-center text-white",
    content: (
      <>
        <svg viewBox="0 0 64 64" className="mx-auto mt-1 mb-2.5 size-16 rounded-full bg-landing-sun fill-landing-green">
          <circle cx="32" cy="26" r="11" />
          <ellipse cx="32" cy="60" rx="21" ry="20" />
        </svg>
        <p className="text-lg font-bold">{person.name}</p>
        <p className="text-landing-green-soft">{person.work}</p>
        <p className="mt-3.5 rounded-[10px] bg-white p-2 font-semibold text-landing-green">Shop the kiln</p>
        <p className="mt-1.5 rounded-[10px] bg-white p-2 font-semibold text-landing-green">Book a class</p>
      </>
    ),
  },
  {
    at: { right: "10px", top: "332px", turn: "-3deg" },
    from: [-350, -50],
    near: [-20, 0],
    seconds: 5.6,
    show: "wide",
    face: "w-66 bg-card p-4",
    content: (
      <>
        <p className="flex justify-between">
          <span className="font-bold">Last 7 days</span>
          <span className="text-muted-foreground">{clicksThisWeek} clicks</span>
        </p>
        <div className="mt-3 flex h-18 items-end gap-1.5">
          {week.map((clicks, day) => (
            <span
              key={day}
              className="flex-1 origin-bottom rounded-t-[3px] bg-trail motion-safe:animate-grow"
              style={{ height: `${(clicks / Math.max(...week)) * 100}%`, animationDelay: `${1 + day * 0.05}s` }}
            />
          ))}
        </div>
      </>
    ),
  },
  {
    at: { right: "96px", top: "524px", turn: "3deg" },
    from: [-280, -210],
    near: [-14, -10],
    seconds: 7.2,
    show: "wide",
    face: "w-54 bg-trail-tint p-4",
    content: (
      <>
        <p className="font-bold">Connect your AI</p>
        <p className="mt-1">Ask it to make, find and check your links</p>
        <p className="mt-3 flex items-center gap-2 font-semibold">
          <span className="grid size-5 place-items-center rounded-full bg-trail text-background">
            <Check strokeWidth={3} className="size-3" />
          </span>
          Connected
        </p>
      </>
    ),
  },
  {
    at: { left: "calc(50% - 232px)", top: "566px", turn: "-4deg" },
    from: [130, -190],
    near: [8, -14],
    seconds: 6.2,
    face: "w-38 bg-white p-4 pb-3 text-landing-sun-ink",
    content: <HeroCode sample={sample} label className="text-landing-green" />,
  },
  {
    at: { left: "calc(50% - 52px)", top: "586px", turn: "2deg" },
    from: [0, -210],
    near: [0, -16],
    seconds: 5.4,
    show: "wide",
    face: "h-59 w-43 bg-landing-green p-4.5 text-white",
    content: (
      <>
        <p className="text-[1.9375rem] leading-[0.95] font-bold tracking-[-0.04em]">Open day</p>
        <p className="mt-2">Saturday, 10 to 4</p>
        <div className="mt-4 w-21 rounded-lg bg-white p-2">
          <HeroCode sample={sample} className="text-landing-green" />
        </div>
      </>
    ),
  },
  {
    at: { left: "calc(50% + 142px)", top: "572px", turn: "-3deg" },
    from: [-140, -190],
    near: [-8, -14],
    seconds: 6.6,
    show: "widest",
    face: "w-46 bg-card p-4",
    content: (
      <>
        <p className="text-muted-foreground">Same printed code,</p>
        <p className="text-[1.0625rem] font-bold">new address</p>
        <p className="mt-3.5 text-muted-foreground line-through">mirasen.example/26</p>
        <p className="font-semibold text-trail">mirasen.example/27</p>
      </>
    ),
  },
];

/** Written out, because Tailwind reads class names from the source. */
const shown = { tablet: "max-md:hidden", wide: "max-[1140px]:hidden", widest: "max-[1340px]:hidden" };

/** Four of them come back at the end of the page. */
const back = (index: number, at: Place["at"], show?: Place["show"]): Place => ({ ...cards[index], at, show });
export const lastCards = [
  back(0, { left: "60px", top: "110px", turn: "-4deg" }),
  back(6, { left: "150px", top: "390px", turn: "3deg" }, "wide"),
  back(4, { right: "36px", top: "84px", turn: "4deg" }, "tablet"),
  back(7, { right: "150px", top: "430px", turn: "-4deg" }),
];

export const HeroCards = ({ cards, enter = false }: { cards: Place[]; enter?: boolean }) => (
    <div aria-hidden="true" className="hero-cards">
      {cards.map(({ at, from, near, seconds, show, face, content }, index) => (
        <div
          key={index}
          data-enter={enter ? "settle" : undefined}
          className={cn("hero-card", show && shown[show])}
          style={
            {
              "--left": at.left,
              "--right": at.right,
              "--top": at.top,
              "--turn": at.turn,
              "--from-x": `${from[0]}px`,
              "--from-y": `${from[1]}px`,
              "--near-x": `${near[0]}px`,
              "--near-y": `${near[1]}px`,
              "--drift": `${seconds}s`,
              "--wait": `${(0.15 + index * 0.1).toFixed(2)}s`,
            } as React.CSSProperties
          }
        >
          <div className={cn("hero-face overflow-hidden rounded-[18px] text-sm leading-[1.35] shadow-float dark:ring-1 dark:ring-white/10", face)}>
            {content}
          </div>
        </div>
      ))}
    </div>
);

export function Hero() {
  return (
    // It reaches up behind the header, which floats above the dots.
    <section className="landing-dots relative isolate -mt-18 overflow-hidden bg-landing pt-18">
      <HeroStage className="relative mx-auto max-w-[1400px] min-[1140px]:h-[50rem]">
        <div className="relative z-10 mx-auto w-[min(38.75rem,calc(100%-2rem))] pt-14 text-center min-[1140px]:w-[33rem] min-[1140px]:pt-21 min-[1340px]:w-[38.75rem]">
          <h1 className="text-[clamp(2.75rem,5.4vw,4.75rem)] leading-none font-bold tracking-[-0.045em]">
            One link for your <span className="sr-only">{heard}</span>
            <HeroWord words={words} />
          </h1>
          <p className="mx-auto mt-3.5 max-w-[54ch] text-[1.0625rem] text-pretty text-muted-foreground sm:text-[1.1875rem]">
            Shorten it, print it, put it on your page, or just ask your AI.
          </p>
          <div className="mt-7">
            <PasteBox host={appHost()}>
              Free. No card needed.{" "}
              <Link
                href="/dashboard/bio"
                prefetch={false}
                className="inline-block rounded-sm font-medium text-foreground underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/60"
              >
                Or make a bio page
              </Link>
            </PasteBox>
          </div>
        </div>
        <HeroCards cards={cards} />
        <div className="relative z-10 flex justify-center pb-6 min-[1140px]:absolute min-[1140px]:right-4 min-[1140px]:bottom-3 min-[1140px]:pb-0">
          <HeroPause />
        </div>
      </HeroStage>
    </section>
  );
}
