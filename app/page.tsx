import { ChevronDown } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { preload } from "react-dom";
import { LandingFeatures, posterRatio } from "@/components/landing-features";
import { LandingHeader } from "@/components/landing-header";
import { LandingTrust } from "@/components/landing-trust";
import { LiveDemo } from "@/components/live-demo";
import { QrShowcase } from "@/components/qr-showcase";
import { TrailMarker } from "@/components/trail-marker";
import { buttonVariants } from "@/components/ui/button";
import { UseCases } from "@/components/use-cases";
import { Visitor } from "@/components/visitor";
import { Wordmark } from "@/components/wordmark";
import { IMAGES_PER_USER, imagesOn } from "@/lib/images/limits";
import { templates, TEMPLATES, type Template } from "@/lib/posters/content";
import { presets } from "@/lib/qr/design";
import { cornerSample, dotSample } from "@/lib/qr/draw";
import { site } from "@/lib/site";
import { cn } from "cn";

export const metadata: Metadata = { alternates: { canonical: "/" } };

const address = new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000");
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

const design = (template: Template, heading: string, text: string, action: string, colours: { main?: string; accent?: string } = {}) => ({
  ratio: posterRatio(template),
  art: {
    kind: "poster" as const,
    template,
    content: { ...sampleOf(template), ...colours, heading, text, action },
    label: `Sample: ${templates[template].name}, “${heading}”`,
  },
});
const cases = [
  {
    name: "College events",
    title: "Know which poster brings people",
    link: "/campus-fest",
    points: [
      "Print an A3 poster with the code already on it.",
      "Give each design its own tag, and see which one gets scanned.",
      "The programme changed? Point the link to the new one. The posters still work.",
    ],
    ...design("poster", "Campus fest", "Music, food and games\nMain lawn, from 10:00", "Scan for the programme", { main: "#7a1f3d", accent: "#ffc94a" }),
  },
  {
    name: "Cafés and shops",
    title: "Change the menu, keep the code",
    link: "/our-menu",
    points: [
      "Put a table stand on every table.",
      "A new menu needs no new print. Only the link changes.",
      "See which days people look at it most.",
    ],
    ...design("table", "Today’s menu", "Order at the counter when you are ready.", "Scan to see it"),
  },
  {
    name: "Creators",
    title: "See which app sends your viewers",
    link: "/new-video",
    points: [
      "Share one copy on Instagram and another on WhatsApp, and compare them.",
      "Make a story picture with the code in it.",
      "Let an offer end at a set time, or after a number of clicks.",
    ],
    ...design("story", "New video is out", "How I plan a week of cooking.", "Scan to watch"),
  },
  {
    name: "Portfolios",
    title: "One name for your card and your resume",
    link: "/my-work",
    points: [
      "Choose a name that people can remember and type.",
      "Use separate copies on your card and in your resume, and see which one gets opened.",
      "Moved your site? Change the link, and the old card still works.",
    ],
    ...design("card", "Maya Rao", "Interior design", "Scan for my work"),
  },
];

const steps = [
  ["Paste an address", "Choose a name for the link, or take a random code."],
  ["Share it", "Send the short link, or print its QR code on a poster, menu or card."],
  ["Follow the trail", "See how many people came, from where, and on which device."],
];

const link =
  "rounded-sm font-semibold text-foreground underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/60";
const questions: [string, React.ReactNode][] = [
  ["What does it cost?", "Nothing. TapTrail is free, and there is no paid plan."],
  ["Do I need an account?", "To make links, yes. People who open your links do not need one."],
  [
    "Are there limits?",
    `You can make up to 200 links a day.${images ? ` An account can hold ${IMAGES_PER_USER} pictures, 30 new ones a day.` : ""} There is no limit on how often a link can be opened, unless you set one.`,
  ],
  [
    "Can I change a link after I shared it?",
    "Yes. You can change where it leads, turn it off and on, and add a password. Only the short name stays as it is, so printed codes keep working.",
  ],
  [
    "What happens when I delete a link?",
    "It stops working at once and disappears from your list. Its name is not given to anyone else. TapTrail keeps the link and its clicks hidden, so deleting does not erase them.",
  ],
  [
    "What do you save about people who click?",
    <>
      The time, country, region, kind of device, browser, system, and the site or copy they came from. No IP address, no
      name, and no cookies on short links. The <Link href="/privacy" prefetch={false} className={link}>privacy page</Link> has every detail.
    </>,
  ],
  [
    "Can I check how it counts?",
    <>
      Yes. The code is public <a href={site.repo} className={link}>on GitHub</a>, and you can run your own copy.
    </>,
  ],
];

const footer = [
  ["/privacy", "Privacy"],
  ["/terms", "Terms of use"],
  ["/report", "Report a link"],
  [`${site.repo}/issues`, "Report a problem"],
  [site.repo, "GitHub"],
];

export default function Home() {
  // The pattern on the first sign. Without this the browser finds it only after the styles.
  preload("/contours.svg", { as: "image", fetchPriority: "high" });
  // Each section starts on its own, so a slow phone can answer a tap in between.
  return (
    <>
      <LandingHeader />
      <main id="main" className="flex-1">
        <Suspense>
          <section className={cn(wrap, "pt-3 sm:pt-5")}>
            <Sign className="grid items-center gap-10 px-4 pt-9 pb-4 sm:p-12 lg:min-h-[min(43rem,calc(100dvh-7.5rem))] lg:grid-cols-2 lg:gap-14 lg:p-14">
              <div>
                <h1 className="max-w-[12ch] text-display font-extrabold">Short links that show where clicks come from</h1>
                <p className="mt-6 max-w-[40ch] text-lg leading-relaxed text-pretty text-white/90 sm:text-xl sm:leading-relaxed">
                  Make a short link or a QR code, share it, and see the place, device and app your clicks come from. It’s free.
                </p>
                <div className="mt-8">
                  <Start />
                </div>
              </div>
              <LiveDemo />
            </Sign>
          </section>
        </Suspense>

        <Suspense>
          <section id="features" aria-labelledby="features-title" className={cn(wrap, "alone py-20 sm:py-28")}>
            <h2 id="features-title" className="text-title font-bold">
              What you can do
            </h2>
            <LandingFeatures target={address.origin} images={images} />
          </section>
        </Suspense>

        <Suspense>
          <section id="qr" aria-labelledby="qr-title" className="alone border-y bg-card">
            <div className={cn(wrap, "py-20 sm:py-28")}>
              <h2 id="qr-title" className="max-w-[18ch] text-title font-bold text-balance">
                Try the QR studio
              </h2>
              <p className={lead}>Change the style and the template. What you see is what you would download.</p>
              <QrShowcase styles={styles} templates={showTemplates} target={address.origin} host={address.host} />
            </div>
          </section>
        </Suspense>

        <Suspense>
          <section aria-labelledby="cases-title" className={cn(wrap, "alone py-20 sm:py-28")}>
            <h2 id="cases-title" className="text-title font-bold">
              Made for things people share
            </h2>
            <UseCases cases={cases} target={address.origin} />
          </section>
        </Suspense>

        <Suspense>
          <section id="how" aria-labelledby="how-title" className="alone contours bg-sign text-white">
            <div className={cn(wrap, "py-20 sm:py-24")}>
              <h2 id="how-title" className="text-title font-bold">
                How it works
              </h2>
              <ol className="mt-10 grid gap-10 md:mt-14 md:grid-cols-3 md:gap-0">
                {steps.map(([title, text], index) => (
                  <li key={title} className="relative flex gap-5 md:block md:pr-10">
                    {/* The path from one mark to the next. */}
                    {index < steps.length - 1 ? (
                      <span
                        aria-hidden="true"
                        className="absolute top-14 -bottom-8 left-[0.6875rem] border-l-2 border-dashed border-white/50 md:top-[1.3125rem] md:right-3 md:bottom-auto md:left-10 md:border-t-2 md:border-l-0"
                      />
                    ) : null}
                    <TrailMarker className="h-11 w-5.5 rounded-[4px]" />
                    <div>
                      <h3 className="text-2xl font-bold tracking-tight md:mt-7">{title}</h3>
                      <p className="mt-2 max-w-[34ch] text-lg text-pretty text-white/90">{text}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </section>
        </Suspense>

        <Suspense>
          <section id="trust" aria-labelledby="trust-title" className="alone border-b bg-card">
            <div className={cn(wrap, "py-20 sm:py-28")}>
              <h2 id="trust-title" className="max-w-[20ch] text-title font-bold text-balance">
                It counts clicks and does not follow people
              </h2>
              <LandingTrust checked={checked} />
            </div>
          </section>
        </Suspense>

        <Suspense>
          <section
            id="questions"
            aria-labelledby="questions-title"
            className={cn(wrap, "alone grid gap-8 py-20 sm:py-28 lg:grid-cols-[1fr_1.6fr] lg:gap-16")}
          >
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
          </section>
        </Suspense>

        <Suspense>
          <section aria-labelledby="start-title" className={cn(wrap, "pb-20 sm:pb-28")}>
            <Sign className="flex flex-col items-start justify-between gap-8 px-5 py-10 sm:p-14 md:flex-row md:items-center">
              <h2 id="start-title" className="text-title font-bold text-balance">
                Mark your first trail
              </h2>
              <Start />
            </Sign>
          </section>
        </Suspense>
      </main>

      <footer className="border-t bg-card">
        <div className={cn(wrap, "flex flex-col gap-x-10 gap-y-4 py-8 lg:flex-row lg:items-center lg:justify-between")}>
          <div className="flex flex-wrap items-center gap-x-4">
            <Wordmark />
            <p className="pt-[0.2em] text-muted-foreground">Short links with honest click counts</p>
          </div>
          <nav aria-label="Footer">
            <ul className="flex flex-wrap gap-x-6">
              {footer.map(([href, label]) => (
                <li key={href}>
                  <a
                    href={href}
                    className="inline-flex min-h-11 items-center rounded-sm text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/60"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </footer>
    </>
  );
}
