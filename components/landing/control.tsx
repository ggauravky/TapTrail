import { KeyRound } from "lucide-react";
import { Heading, More, Part, Phone, Sample, wrap } from "@/components/landing/parts";
import { imagesOn } from "@/lib/images/limits";
import { portfolio, total } from "@/lib/landing/sample";
import { FAILED_DAYS } from "@/lib/checks/result";
import { OPEN_LINK, visitorTexts } from "@/lib/links/visitor-page";
import { appHost } from "@/lib/links/short-url";
import { pages } from "@/lib/pages";
import { cn } from "cn";

const CLICK_LIMIT = 100;
const switches = [
  { id: "gate-locked", title: "Ask for a password", text: "Only people who know it get through" },
  { id: "gate-expired", title: "End on a date", text: "30 November, which has passed" },
  { id: "gate-full", title: `Stop after ${CLICK_LIMIT} clicks`, text: `It has had ${total(portfolio)}` },
  { id: "gate-off", title: "Turn off", text: "You can turn it on again at any time" },
];

const days = new Intl.NumberFormat("en").format(FAILED_DAYS);
const more: [title: string, text: string][] = [
  ["Names you choose", "Use letters, numbers and hyphens. If a name is taken, you get free ones to pick from."],
  ["Change it after sharing", "Give the link a new address. The short link and every printed code stay the same."],
  ["Find it again", "Put tags on your links, and search by name, address or tag."],
  ["One copy for each place", "Make a copy for WhatsApp and one for Instagram. The statistics then show which one brought the click."],
  ["Broken links get marked", `TapTrail opens your links now and then. After failed checks on ${days} different days it marks a link, and never changes it.`],
  ...(imagesOn() ? [["Pictures too", "Upload a picture, and the short link shows it."] satisfies [string, string]] : []),
];

const Message = ({ name, texts: [title, text], children }: { name: string; texts: readonly [string, string]; children?: React.ReactNode }) => (
  <div className={cn("gate-page size-full flex-col items-center justify-center p-6 text-center", name)}>
    <p className="text-2xl leading-tight font-semibold tracking-tight text-balance">{title}</p>
    <p className="mt-3 text-pretty text-muted-foreground">{text}</p>
    {children}
  </div>
);

/** The switches are checkboxes, and CSS shows the page that the app itself would show first. */
export const Control = () => (
  <Part id="control" ground="white">
    <div className={wrap}>
      <Heading id="control" title="You decide who gets in, and for how long." />
      <div className="gate mt-10 grid items-center gap-10 sm:mt-14 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-20">
        <div className="min-w-0 rounded-2xl border bg-background shadow-card" data-enter="">
          <div className="flex items-center gap-4 border-b p-5 sm:p-7">
            <span aria-hidden="true" className="h-7 w-3 rounded-[3px] bg-trail" />
            <div className="min-w-0 flex-1">
              <p className="text-xl font-semibold tracking-tight">/{portfolio.name}</p>
              <p className="truncate text-muted-foreground">{portfolio.destination}</p>
            </div>
          </div>
          <ul className="divide-y px-5 sm:px-7">
            {switches.map(({ id, title, text }) => (
              <li key={id}>
                <label htmlFor={id} className="flex min-h-18 cursor-pointer items-center justify-between gap-5 py-3.5">
                  <span>
                    <span className="block text-lg font-medium">{title}</span>
                    <span className="block text-muted-foreground">{text}</span>
                  </span>
                  <input
                    id={id}
                    type="checkbox"
                    role="switch"
                    autoComplete="off"
                    className="relative h-8 w-14 shrink-0 cursor-pointer appearance-none rounded-full bg-input outline-none transition-colors duration-150 before:absolute before:top-1 before:left-1 before:size-6 before:rounded-full before:bg-background before:transition-transform before:duration-150 checked:bg-trail checked:before:translate-x-6 focus-visible:ring-3 focus-visible:ring-ring/60"
                  />
                </label>
              </li>
            ))}
          </ul>
        </div>
        <figure className="mx-auto w-full max-w-72">
          <Phone className="h-[33rem]">
            <div role="status" className="size-full">
              <div className="gate-page gate-open size-full flex-col">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/landing/portfolio.svg" alt="" width="272" height="250" loading="lazy" className="h-62 w-full object-cover" />
                <div className="p-6">
                  <p className="text-sm text-muted-foreground">ggauravky.vercel.app</p>
                  <p className="mt-2 text-3xl font-bold tracking-tight">Gaurav</p>
                  <p className="mt-2 text-pretty text-muted-foreground">AI/ML and full stack developer. Have a look at my projects.</p>
                </div>
              </div>
              <Message name="gate-locked" texts={visitorTexts.locked}>
                <span className="mt-6 flex h-12 w-full items-center gap-2 rounded-lg border border-input px-4 text-muted-foreground">
                  <KeyRound aria-hidden="true" className="size-4" /> Password
                </span>
                <span className="mt-3 flex h-12 w-full items-center justify-center rounded-full bg-primary font-medium text-primary-foreground">{OPEN_LINK}</span>
              </Message>
              <Message name="gate-full" texts={visitorTexts.full} />
              <Message name="gate-expired" texts={visitorTexts.expired} />
              <Message name="gate-off" texts={visitorTexts.off} />
            </div>
          </Phone>
          <figcaption className="mt-4 text-center text-sm text-muted-foreground">What visitors of {appHost()}/{portfolio.name} see</figcaption>
          <Sample className="text-center" />
        </figure>
      </div>
      <dl className="mt-16 gap-x-20 space-y-8 sm:mt-20 lg:columns-2">
        {more.map(([title, text]) => (
          <div key={title} className="max-w-[52ch] break-inside-avoid">
            <dt className="text-lg font-semibold">{title}</dt>
            <dd className="mt-1 text-pretty text-muted-foreground">{text}</dd>
          </div>
        ))}
      </dl>
      <More href={pages.locks.path} className="mt-8">
        {pages.locks.label}
      </More>
    </div>
  </Part>
);
