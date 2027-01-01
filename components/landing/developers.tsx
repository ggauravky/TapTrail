import Link from "next/link";
import { Command } from "@/components/command";
import { ExampleAnswer } from "@/components/landing/example-answer";
import { choice, Heading, More, Part, wrap } from "@/components/landing/parts";
import { buttonVariants } from "@/components/ui/button";
import { PER_DAY, PER_MINUTE } from "@/lib/api/limits";
import { siteUrl } from "@/lib/app-url";
import { answerExample, curlExample, javascriptExample } from "@/lib/docs/api-example";
import { portfolio } from "@/lib/landing/sample";
import { pages } from "@/lib/pages";
import { cn } from "cn";

const base = new URL("/api/v1", siteUrl()).href;
const example = { destination: `https://${portfolio.destination}`, name: portfolio.name, tag: "work", order: "portfolio-2027" };
const number = new Intl.NumberFormat("en");

const facts: [string, React.ReactNode][] = [
  ["Keys that only read, or also write", "You choose for each key, and how long it works."],
  ["Nothing is made twice", <>Send an <code key="c">Idempotency-Key</code>, and a repeated request gives the same link.</>],
  ["Clear limits", `${PER_MINUTE} requests a minute for each key, ${number.format(PER_DAY)} a day for each account.`],
  ["Ready for your tools", <>There is an <a key="a" href="/api/v1/openapi.json" className="rounded-sm underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/60">OpenAPI file</a>, and a prompt for your coding agent in the docs.</>],
];

export const Developers = () => (
  <Part id="developers" ground="night">
    <div className={wrap}>
      <Heading id="developers" title="An API that does what it says." />
      <div className="mt-10 grid items-start gap-5 sm:mt-14 lg:grid-cols-2">
        <div className="group/code min-w-0">
          <fieldset className="mb-4 flex w-fit gap-1 rounded-full bg-muted p-1">
            <legend className="sr-only">Language</legend>
            <label className={cn("relative", choice)}>
              <input type="radio" name="code" id="code-curl" defaultChecked autoComplete="off" className="sr-only" />
              curl
            </label>
            <label className={cn("relative", choice)}>
              <input type="radio" name="code" id="code-js" autoComplete="off" className="sr-only" />
              JavaScript
            </label>
          </fieldset>
          <div className={cn("hidden", "group-has-[#code-curl:checked]/code:block")}>
            <Command text={curlExample(base, example)} label="Request" what="Copy" />
          </div>
          <div className={cn("hidden", "group-has-[#code-js:checked]/code:block")}>
            <Command text={javascriptExample(base, example)} label="Request" what="Copy" />
          </div>
        </div>
        <ExampleAnswer text={answerExample(siteUrl(), example)} />
      </div>
      <dl className="mt-14 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
        {facts.map(([title, text]) => (
          <div key={title}>
            <dt className="text-lg font-semibold text-balance">{title}</dt>
            <dd className="mt-1.5 text-pretty text-muted-foreground">{text}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-2">
        <Link href="/dashboard/api" prefetch={false} className={buttonVariants({ size: "lg", className: "px-7" })}>
          Get an API key
        </Link>
        <More href={pages.api.path}>Read the API docs</More>
      </div>
    </div>
  </Part>
);
