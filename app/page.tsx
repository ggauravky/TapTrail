import { ChevronDown } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { preload } from "react-dom";
import { AskDemo } from "@/components/ask-demo";
import { JsonLd } from "@/components/json-ld";
import { AskList, AskSafety, ConnectSteps } from "@/components/landing-ask";
import { LandingFeatures, posterRatio } from "@/components/landing-features";
import { LandingHeader } from "@/components/landing-header";
import { LandingTrust } from "@/components/landing-trust";
import { QrShowcase } from "@/components/qr-showcase";
import { SiteFooter } from "@/components/site-footer";
import { buttonVariants } from "@/components/ui/button";
import { Visitor } from "@/components/visitor";
import { siteUrl } from "@/lib/app-url";
import { IMAGES_PER_USER, imagesOn } from "@/lib/images/limits";
import { absolute, pageMetadata, pages } from "@/lib/pages";
import { templates, TEMPLATES, type Template } from "@/lib/posters/content";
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

const wrap = "mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8";
const lead = "mt-4 max-w-[52ch] text-lg text-pretty text-muted-foreground sm:text-xl";

/**
 * Yellow on the green sign, the way a trail mark is painted. Not loaded ahead:
 * the sign-in code is as large as this whole page.
 */
function Start() {
  const style = buttonVariants({
    size: "lg",
    className: "bg-marker px-7 text-lg text-[#15201a] hover:bg-[#ffcb2e] focus-visible:ring-white sm:h-13",
  });
  return (
    <div className="grid gap-3 sm:flex sm:flex-wrap">
      <Visitor
        guest={
          <Link href="/sign-up" prefetch={false} className={style}>
            Make a short link
          </Link>
        }
        member={
          <Link href="/dashboard" prefetch={false} className={style}>
            Open your dashboard
          </Link>
        }
      />
      <a
        href="#connect"
        className={buttonVariants({
          variant: "outline",
          size: "lg",
          className:
            "border-white/70 bg-transparent px-7 text-lg text-white shadow-none hover:bg-white/15 hover:text-white focus-visible:ring-white sm:h-13 dark:border-white/70 dark:bg-transparent dark:hover:bg-white/15",
        })}
      >
        Connect to Claude
      </a>
    </div>
  );
}

/** A road sign: green board with a painted line just inside the edge. */
const Sign = ({ className, children }: { className?: string; children: React.ReactNode }) => (
  <div className="contours rounded-2xl bg-sign p-2 text-white sm:rounded-[1.75rem] sm:p-2.5">
    <div className={cn("rounded-lg border-2 border-white/85 sm:rounded-[1.125rem]", className)}>{children}</div>
  </div>
);

const styles = presets.map(({ name, design }) => ({
  name,
  design,
  dots: dotSample(design.dots),
  corner: cornerSample(design.corners),
}));

/** The studio's own samples. The card has no address here, because nobody owns the sample one. */
const sampleOf = (id: Template) =>
  id === "card" ? { ...templates.card.sample, text: "Interior design" } : templates[id].sample;
const showTemplates = TEMPLATES.map((id) => ({
  id,
  name: templates[id].name,
  size: templates[id].size,
  ratio: posterRatio(id),
  content: sampleOf(id),
}));

const link =
  "rounded-sm font-semibold text-foreground underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/60";
const questions: [string, React.ReactNode][] = [
  ["What does it cost?", "Nothing. TapTrail is free, and there is no paid plan."],
  ["Do I need an account?", "To make links, yes. People who open your links do not need one."],
  [
    "Do I need an AI assistant?",
    "No. Everything works on the website, and some things only there, such as the QR studio, posters, passwords and end dates.",
  ],
  [
    "Which assistants work with TapTrail?",
    <>
      We have tested Claude Code. TapTrail uses the open standard MCP, so another app can work too if it lets you add a
      remote server and send an API key. Read{" "}
      <Link href={pages.mcp.path} prefetch={false} className={link}>how to connect an assistant</Link>.
    </>,
  ],
  [
    "What does the company behind my assistant see?",
    <>
      What you write, and what TapTrail answers: the names, addresses, tags and click counts of the links you ask about.
      TapTrail itself does not keep your messages. More is on the <Link href="/privacy" prefetch={false} className={link}>privacy page</Link>.
    </>,
  ],
  [
    "Are there limits?",
    `You can make up to 200 links a day, 100 of them through assistants.${images ? ` An account can hold ${IMAGES_PER_USER} pictures, 30 new ones a day.` : ""} There is no limit on how often a link can be opened, unless you set one.`,
  ],
  [
    "Can I change a link after I shared it?",
    <>
      Yes. You can change where it leads, turn it off and on, and add a password. Only the short name stays as it is, so
      printed codes keep working. Read <Link href={pages.printed.path} prefetch={false} className={link}>how to change a printed QR code</Link>.
    </>,
  ],
  [
    "What happens when I delete a link?",
    "It stops working at once and disappears from your list. Its name is not given to anyone else. TapTrail keeps the link and its clicks hidden, so deleting does not erase them.",
  ],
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
  // The pattern on the first sign. Without this the browser finds it only after the styles.
  preload("/contours.svg", { as: "image", fetchPriority: "high" });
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
        <section className={cn(wrap, "pt-3 sm:pt-5")}>
          <Sign className="grid items-center gap-10 px-4 pt-9 pb-4 sm:p-12 lg:min-h-[min(43rem,calc(100dvh-7.5rem))] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-14 lg:p-14">
            <div>
              <h1 className="max-w-[11ch] text-display font-extrabold">Short links, just by asking your&nbsp;AI</h1>
              <p className="mt-6 max-w-[40ch] text-lg leading-relaxed text-pretty text-white/90 sm:text-xl sm:leading-relaxed">
                TapTrail is a free URL shortener with QR codes and click analytics. Ask Claude to make, find and check your links, or do it all on the website.
              </p>
              <div className="mt-8">
                <Start />
              </div>
            </div>
            <AskDemo origin={address.origin} host={address.host} />
          </Sign>
        </section>

        <Suspense>
          <section id="connect" aria-labelledby="connect-title" className={cn(wrap, "alone py-14 sm:py-24 lg:py-28")}>
            <h2 id="connect-title" className="max-w-[20ch] text-title font-bold text-balance">
              Connect Claude in three steps
            </h2>
            <p className={lead}>It takes a free TapTrail account and one API key.</p>
            <ConnectSteps endpoint={new URL("/api/mcp", address).href} />
          </section>
        </Suspense>

        <Suspense>
          <section id="ask" aria-labelledby="ask-title" className="alone border-y bg-card">
            <div className={cn(wrap, "py-14 sm:py-24 lg:py-28")}>
              <h2 id="ask-title" className="text-title font-bold">
                What you can ask
              </h2>
              <p className={lead}>Write as you normally would. Hinglish and typos are fine.</p>
              <AskList />
            </div>
          </section>
        </Suspense>

        <Suspense>
          <section id="safety" aria-labelledby="safety-title" className="alone contours bg-sign text-white">
            <div className={cn(wrap, "py-14 sm:py-24 lg:py-28")}>
              <h2 id="safety-title" className="max-w-[18ch] text-title font-bold text-balance">
                You decide how far it goes
              </h2>
              <AskSafety checked={checked} guide={pages.mcp.path} />
            </div>
          </section>
        </Suspense>

        <Suspense>
          <section id="features" aria-labelledby="features-title" className={cn(wrap, "alone py-14 sm:py-24 lg:py-28")}>
            <h2 id="features-title" className="max-w-[20ch] text-title font-bold text-balance">
              No AI? It all works on the website
            </h2>
            <p className={lead}>An assistant is one way in. Your dashboard does the same, and more.</p>
            <LandingFeatures images={images} guide={pages.locks.path} />
          </section>
        </Suspense>

        <Suspense>
          <section id="qr" aria-labelledby="qr-title" className="alone border-y bg-card">
            <div className={cn(wrap, "py-14 sm:py-24 lg:py-28")}>
              <h2 id="qr-title" className="max-w-[18ch] text-title font-bold text-balance">
                Try the QR studio
              </h2>
              <p className={lead}>Pick a style, add your logo, and put the code on one of seven designs to print. TapTrail reads every code back before you download it as PNG, SVG or PDF.</p>
              <QrShowcase styles={styles} templates={showTemplates} target={address.origin} host={address.host} />
            </div>
          </section>
        </Suspense>

        <Suspense>
          <section id="trust" aria-labelledby="trust-title" className={cn(wrap, "alone py-14 sm:py-24 lg:py-28")}>
              <h2 id="trust-title" className="max-w-[20ch] text-title font-bold text-balance">
                It counts clicks and does not follow people
              </h2>
              <LandingTrust />
          </section>
        </Suspense>

        <Suspense>
          <section id="questions" aria-labelledby="questions-title" className="alone border-t">
            <div className={cn(wrap, "grid gap-8 py-14 sm:py-24 lg:py-28 lg:grid-cols-[1fr_1.6fr] lg:gap-16")}>
            <h2 id="questions-title" className="text-title font-bold">
              Questions
            </h2>
            <div className="divide-y border-y">
              {questions.map(([question, answer]) => (
                <details key={question} name="questions" className="group">
                  <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 rounded-sm py-3 text-xl font-bold tracking-tight outline-none focus-visible:ring-3 focus-visible:ring-ring/60 [&::-webkit-details-marker]:hidden">
                    <span className="pt-[0.15em]">{question}</span>
                    <ChevronDown
                      aria-hidden="true"
                      className="size-6 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180"
                    />
                  </summary>
                  <p className="max-w-[62ch] pb-6 text-lg text-pretty text-muted-foreground">{answer}</p>
                </details>
              ))}
            </div>
            </div>
          </section>
        </Suspense>

        <Suspense>
          <section aria-labelledby="start-title" className={cn(wrap, "pb-14 sm:pb-24")}>
            <Sign className="flex flex-col items-start justify-between gap-8 px-5 py-10 sm:p-14 md:flex-row md:items-center">
              <h2 id="start-title" className="text-title font-bold text-balance">
                Make your first short link
              </h2>
              <Start />
            </Sign>
          </section>
        </Suspense>
      </main>

      <SiteFooter />
    </>
  );
}
