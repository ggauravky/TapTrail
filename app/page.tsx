import { Check, ChevronDown, ChevronRight, X } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { JsonLd } from "@/components/json-ld";
import { LandingConnect } from "@/components/landing-connect";
import { LandingFeatures } from "@/components/landing-features";
import { LandingHeader } from "@/components/landing-header";
import { LandingProduct } from "@/components/landing-product";
import { SiteFooter } from "@/components/site-footer";
import { buttonVariants } from "@/components/ui/button";
import { Visitor } from "@/components/visitor";
import { siteUrl } from "@/lib/app-url";
import { IMAGES_PER_USER, imagesOn } from "@/lib/images/limits";
import { GUIDE_APPS, TESTED_APPS } from "@/lib/keys/connect";
import { absolute, pageMetadata, pages } from "@/lib/pages";
import { templates, type Template } from "@/lib/posters/content";
import { posterRatio } from "@/lib/posters/scene";
import { presets } from "@/lib/qr/design";
import { cornerSample, dotSample } from "@/lib/qr/draw";
import { site } from "@/lib/site";
import { cn } from "cn";

export const metadata: Metadata = {
  ...pageMetadata(pages.home),
  // Read when the site is built. Search engines only look at the home page for them.
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION || undefined,
    other: process.env.BING_SITE_VERIFICATION ? { "msvalidate.01": process.env.BING_SITE_VERIFICATION } : undefined,
  },
};

const address = siteUrl();
// Shown only when they work. Both keys are read when the site is built.
const images = imagesOn();
const checked = Boolean(process.env.SAFE_BROWSING_API_KEY);

const wrap = "mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8";
const part = "alone py-20 sm:py-28 lg:py-32";

const Heading = ({ id, title, children }: { id: string; title: string; children?: React.ReactNode }) => (
  <div className="mx-auto max-w-2xl text-center">
    <h2 id={id} className="text-title font-semibold text-balance">
      {title}
    </h2>
    {children ? <p className="mt-4 text-lg text-pretty text-muted-foreground">{children}</p> : null}
  </div>
);

/** Not loaded ahead: the sign-in code is as large as this whole page. */
function Actions() {
  const main = buttonVariants({ size: "lg", className: "px-7" });
  return (
    <div className="flex flex-wrap justify-center gap-3">
      <Visitor
        guest={
          <Link href="/sign-up" prefetch={false} className={main}>
            Sign up
          </Link>
        }
        member={
          <Link href="/dashboard" prefetch={false} className={main}>
            Dashboard
          </Link>
        }
      />
      <Link href={pages.mcp.path} prefetch={false} className={buttonVariants({ variant: "outline", size: "lg", className: "px-7" })}>
        Read the docs
      </Link>
    </div>
  );
}

const styles = presets.slice(0, 4).map(({ name, design }) => ({
  name,
  design,
  dots: dotSample(design.dots),
  corner: cornerSample(design.corners),
}));

/** The studio's own samples. The card has no address here, because nobody owns the sample one. */
const shown: Template[] = ["poster", "table", "card"];
const showTemplates = shown.map((id) => ({
  id,
  name: templates[id].name,
  size: templates[id].size,
  ratio: posterRatio(id),
  content: id === "card" ? { ...templates.card.sample, text: "Interior design" } : templates[id].sample,
}));

const can = ["Make short links, up to 100 a day", "Search your links and read their clicks", "Make QR codes", "Turn a link off, and on again"];
const cannot = ["Delete a link", "Change where a link leads", "Read or change a link’s password", "See anyone else’s links"];
const facts = [
  ["You can stop it at any time", "Revoke a key or disconnect an app, and it loses access at once."],
  ["Keys are shown only once", "TapTrail stores a scrambled version, so nobody can read it back. Not even we can."],
  ...(checked ? [["Every address is checked", "New links are compared with Google’s list of dangerous sites."]] : []),
];

function Rules({ title, items, yes = false }: { title: string; items: string[]; yes?: boolean }) {
  const Icon = yes ? Check : X;
  return (
    <div className="p-6 sm:p-9">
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

const link =
  "rounded-sm font-medium text-trail underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/60";
const list = (names: readonly string[]) => new Intl.ListFormat("en", { type: "conjunction" }).format(names);
const questions: [string, React.ReactNode][] = [
  ["What does it cost?", "Nothing. TapTrail is free, and there is no paid plan."],
  [
    "Do I need an AI assistant?",
    "No. Everything works on the website, and some things only there, such as the QR studio, posters, passwords and end dates.",
  ],
  [
    "Which assistants work with TapTrail?",
    <>
      TapTrail uses the open standard MCP, so an app can work if it lets you add a remote server. There are guides for{" "}
      {list(GUIDE_APPS)}. {TESTED_APPS.length > 0 ? `We have tested ${list(TESTED_APPS)} ourselves. ` : null}Read{" "}
      <Link href={pages.mcp.path} prefetch={false} className={link}>how to connect an assistant</Link>.
    </>,
  ],
  [
    "What does the company behind my assistant see?",
    <>
      What you write, and what TapTrail answers: the names, addresses, tags and click counts of the links you ask about.
      TapTrail itself does not keep your messages.
    </>,
  ],
  ...(images
    ? [["Can a short link show a picture?", `Yes. Upload a picture, and the short link shows it. An account can hold ${IMAGES_PER_USER} pictures.`] satisfies [string, string]]
    : []),
  [
    "What do you save about people who click?",
    <>
      The time, country, region, kind of device, browser, system, and the site or copy they came from. No IP address and no
      name. The only cookie is a 5-minute pass for pictures behind a password or click limit. The <Link href="/privacy" prefetch={false} className={link}>privacy page</Link> has every detail.
    </>,
  ],
  [
    "Can I check how it counts?",
    <>
      Yes. The code is public <a href={site.repo} className={link}>on GitHub</a>, and you can run your own copy.
    </>,
  ],
];

export default function Home() {
  // Each section starts on its own, so a slow phone can answer a tap in between.
  return (
    <>
      <JsonLd
        data={[
          { "@type": "WebSite", "@id": absolute("/#website"), name: site.name, url: absolute("/"), publisher: { "@id": absolute("/#organization") } },
          {
            "@type": "Organization",
            "@id": absolute("/#organization"),
            name: site.name,
            url: absolute("/"),
            logo: absolute("/icon-512.png"),
            sameAs: [site.repo],
          },
        ]}
      />
      {/* React sends the sections below hidden and shows them with a script. Without scripts, this does.
          In the first layer, because Tailwind hides [hidden] with an important rule in a later one. */}
      <noscript>
        <style>{'@layer theme{body>div[hidden][id^="S:"]{display:block!important}}body>div[id^="S:"]{order:1}body>footer{order:2}'}</style>
      </noscript>
      <LandingHeader />
      <main id="main" className="flex-1">
        {/* Not in a Suspense like the rest: this must be on screen before any script runs. */}
        <section className="relative isolate pt-14 pb-16 sm:pt-24 sm:pb-20">
          <div aria-hidden="true" className="grid-lines absolute inset-x-0 -top-16 -z-10 h-[44rem]" />
          <div className={cn(wrap, "text-center")}>
            <Link
              href={pages.mcp.path}
              prefetch={false}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border bg-background px-4 text-[0.9375rem] font-medium shadow-card transition-colors duration-150 outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60"
            >
              <span className="mr-1 h-3.5 w-1.75 rounded-[2px] bg-trail" />
              New: connect your AI assistant
              <ChevronRight aria-hidden="true" className="size-4 text-muted-foreground" />
            </Link>
            <h1 className="mx-auto mt-7 max-w-[14ch] text-display font-semibold text-balance">Short links, just by asking your&nbsp;AI</h1>
            <p className="mx-auto mt-6 max-w-[52ch] text-lg text-pretty text-muted-foreground sm:text-xl">
              TapTrail is a free URL shortener with QR codes and click analytics. Ask your AI assistant to make, find and check your links, or do it all on the website.
            </p>
            <div className="mt-9">
              <Actions />
            </div>
          </div>
          <div className={cn(wrap, "mt-14 sm:mt-20")}>
            <LandingProduct />
          </div>
        </section>

        <section aria-label="Apps with a guide" className="border-y">
          <div className={cn(wrap, "flex flex-col items-center gap-x-12 gap-y-4 py-8 text-center md:flex-row md:justify-center")}>
            <p className="text-muted-foreground">With guides for</p>
            <ul className="grid grid-cols-2 gap-x-10 gap-y-3 text-lg font-semibold tracking-tight sm:flex">
              {GUIDE_APPS.map((app) => (
                <li key={app}>{app}</li>
              ))}
            </ul>
          </div>
        </section>

        <Suspense>
          <section id="features" aria-labelledby="features-title" className={cn(wrap, part)}>
            <Heading id="features-title" title="From a long address to a link people use">
              Everything here works on the website. Much of it works from your AI assistant too.
            </Heading>
            <LandingFeatures origin={address.origin} host={address.host} styles={styles} templates={showTemplates} />
          </section>
        </Suspense>

        <Suspense>
          <section id="connect" aria-labelledby="connect-title" className="border-t">
            <div className={cn(wrap, part)}>
              <Heading id="connect-title" title="Connect it in three steps">
                Choose your app. It takes a free TapTrail account.
              </Heading>
              <LandingConnect endpoint={new URL("/api/mcp", address).href} />
            </div>
          </section>
        </Suspense>

        <Suspense>
          <section id="safety" aria-labelledby="safety-title" className="border-t">
            <div className={cn(wrap, part)}>
              <Heading id="safety-title" title="You decide how far it goes" />
              <div className="mt-10 grid overflow-hidden rounded-2xl border bg-card shadow-card max-md:divide-y sm:mt-14 md:grid-cols-2 md:divide-x">
                <Rules title="An assistant can" items={can} yes />
                <Rules title="It can never" items={cannot} />
              </div>
              <dl className="mt-10 flex flex-col justify-center gap-x-12 gap-y-6 md:flex-row">
                {facts.map(([title, text]) => (
                  <div key={title} className="md:max-w-80 md:flex-1">
                    <dt className="font-semibold">{title}</dt>
                    <dd className="mt-1 text-pretty text-muted-foreground">{text}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </section>
        </Suspense>

        <Suspense>
          <section id="questions" aria-labelledby="questions-title" className="border-t">
            <div className={cn(wrap, part)}>
              <Heading id="questions-title" title="Questions" />
              <div className="mx-auto mt-10 max-w-3xl divide-y border-y sm:mt-14">
                {questions.map(([question, answer]) => (
                  <details key={question} name="questions" className="group">
                    <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 rounded-sm py-3 text-lg font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/60 [&::-webkit-details-marker]:hidden">
                      <span>{question}</span>
                      <ChevronDown aria-hidden="true" className="size-5 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180" />
                    </summary>
                    <div className="max-w-[64ch] pb-6 text-pretty text-muted-foreground">{answer}</div>
                  </details>
                ))}
              </div>
            </div>
          </section>
        </Suspense>

        <Suspense>
          <section aria-labelledby="start-title" className="border-t">
            <div className={cn(wrap, part)}>
              <Heading id="start-title" title="Make your first short link" />
              <div className="mt-8">
                <Actions />
              </div>
            </div>
          </section>
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}
