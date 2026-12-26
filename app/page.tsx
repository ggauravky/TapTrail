import { Show } from "@clerk/nextjs";
import type { Metadata } from "next";
import Link from "next/link";
import QRCode from "qrcode";
import { Suspense } from "react";
import { GitHubMark } from "@/components/github-mark";
import { LandingFeatures } from "@/components/landing-features";
import { LiveDemo } from "@/components/live-demo";
import { LandingHeader } from "@/components/site-header";
import { TrailMarker } from "@/components/trail-marker";
import { buttonVariants } from "@/components/ui/button";
import { Wordmark } from "@/components/wordmark";
import { site } from "@/lib/site";
import { cn } from "cn";

export const metadata: Metadata = { alternates: { canonical: "/" } };

const address = new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000");
const wrap = "mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8";
const textLink =
  "inline-flex min-h-11 items-center rounded-sm font-semibold underline decoration-current/40 underline-offset-4 outline-none hover:decoration-current focus-visible:ring-3 focus-visible:ring-ring/60";

/** Yellow on the green sign, the way a trail mark is painted. */
function Start({ label }: { label: string }) {
  const style = buttonVariants({
    size: "lg",
    className:
      "bg-marker px-7 text-lg text-[#15201a] hover:bg-[#ffcb2e] focus-visible:ring-white sm:h-13",
  });
  return (
    <div className="min-h-12 sm:min-h-13">
      <Suspense>
        <Show when="signed-out">
          <Link href="/sign-up" className={style}>
            {label}
          </Link>
        </Show>
        <Show when="signed-in">
          <Link href="/dashboard" className={style}>
            Open your dashboard
          </Link>
        </Show>
      </Suspense>
    </div>
  );
}

/** A road sign: green board with a painted line just inside the edge. */
const Sign = ({ className, children }: { className?: string; children: React.ReactNode }) => (
  <div className="contours rounded-2xl bg-sign p-2 text-white sm:rounded-[1.75rem] sm:p-2.5">
    <div className={cn("rounded-lg border-2 border-white/85 sm:rounded-[1.125rem]", className)}>
      {children}
    </div>
  </div>
);

const steps = [
  ["Paste a long address", "Keep the random code or choose a name of your own."],
  ["Share it anywhere", "Send the short link, or print its QR code on a menu, poster or card."],
  ["Follow the trail", "Watch the clicks arrive and see where they come from."],
];

const stack = [
  ["Next.js and React", "Pages and redirects"],
  ["Postgres and Prisma", "Links and click counts"],
  ["Redis", "Fast lookups and limits"],
  ["Clerk and Turnstile", "Sign-in and spam checks"],
];

const footer = [
  {
    title: "Product",
    links: [
      ["/#features", "Features"],
      ["/#how", "How it works"],
      ["/sign-up", "Get started"],
      ["/sign-in", "Sign in"],
    ],
  },
  {
    title: "Project",
    links: [
      [site.repo, "GitHub"],
      [`${site.repo}/issues`, "Report a problem"],
      ["/report", "Report a link"],
      ["/privacy", "Privacy"],
      ["/terms", "Terms of use"],
    ],
  },
];

export default async function Home() {
  const qr = await QRCode.toString(address.origin, {
    type: "svg",
    margin: 2,
    errorCorrectionLevel: "M",
  });

  return (
    <>
      <LandingHeader />
      <main id="main" className="flex-1">
        <section className={cn(wrap, "pt-3 sm:pt-5")}>
          <Sign className="grid items-center gap-10 px-4 py-10 sm:p-12 lg:min-h-[min(44rem,calc(100dvh-7.5rem))] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] lg:gap-12 lg:p-14">
            <div className="animate-settle">
              <h1 className="max-w-[10ch] text-display font-extrabold">
                Every short link leaves a&nbsp;trail
              </h1>
              <p className="mt-6 max-w-[42ch] text-lg leading-relaxed text-pretty text-white/90 sm:text-xl sm:leading-relaxed">
                Shorten an address, share it or print its QR code, and see where the clicks come from.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-x-7 gap-y-3">
                <Start label="Shorten a link" />
                <a href="#how" className={cn(textLink, "text-lg focus-visible:ring-white")}>
                  How it works
                </a>
              </div>
            </div>
            <LiveDemo host={address.host} />
          </Sign>
        </section>

        <section id="features" aria-labelledby="features-title" className={cn(wrap, "py-20 sm:py-28")}>
          <h2 id="features-title" className="max-w-[18ch] text-title font-bold text-balance">
            A short link you stay in charge of
          </h2>
          <LandingFeatures host={address.host} qr={qr} />
        </section>

        <section id="how" aria-labelledby="how-title" className="border-y bg-card">
          <div className={cn(wrap, "py-20 sm:py-28")}>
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
                      className="absolute top-14 -bottom-8 left-[0.6875rem] draw-trail border-l-2 border-dashed border-input md:top-[1.3125rem] md:right-3 md:bottom-auto md:left-10 md:border-t-2 md:border-l-0"
                    />
                  ) : null}
                  <TrailMarker className="h-11 w-5.5 rounded-[4px]" />
                  <div>
                    <h3 className="text-2xl font-bold tracking-tight md:mt-7">{title}</h3>
                    <p className="mt-2 max-w-[34ch] text-lg text-pretty text-muted-foreground">{text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section aria-labelledby="code-title" className={cn(wrap, "pt-20 sm:pt-28")}>
          <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
            <div className="reveal">
              <h2 id="code-title" className="max-w-[14ch] text-title font-bold text-balance">
                Read exactly how it counts
              </h2>
              <p className="mt-5 max-w-[48ch] text-lg text-pretty text-muted-foreground">
                The code is public. See what is saved when someone opens a link, or run your own copy
                with the steps in the README.
              </p>
              <a
                href={site.repo}
                className={buttonVariants({ size: "lg", className: "mt-8 gap-2.5" })}
              >
                <GitHubMark className="size-5" />
                View on GitHub
              </a>
            </div>
            <dl className="reveal divide-y rounded-2xl border bg-card px-5 shadow-card sm:px-7">
              {stack.map(([name, use]) => (
                <div key={name} className="items-baseline justify-between gap-x-6 py-4 pt-[1.15rem] sm:flex">
                  <dt className="text-lg font-bold">{name}</dt>
                  <dd className="text-muted-foreground">{use}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section aria-labelledby="start-title" className={cn(wrap, "py-20 sm:py-28")}>
          <Sign className="flex flex-col items-start justify-between gap-8 px-5 py-10 sm:p-14 md:flex-row md:items-center">
            <h2 id="start-title" className="text-title font-bold text-balance">
              Mark your first trail
            </h2>
            <Start label="Get started" />
          </Sign>
        </section>
      </main>

      <footer className="border-t bg-card">
        <div className={cn(wrap, "grid gap-10 py-12 sm:grid-cols-[1fr_auto_auto] sm:gap-16 lg:gap-24")}>
          <div>
            <Wordmark />
            <p className="mt-2 text-muted-foreground">Short links with honest click counts.</p>
          </div>
          {footer.map(({ title, links }) => (
            <nav key={title} aria-label={title}>
              <h2 className="font-bold">{title}</h2>
              <ul className="mt-1">
                {links.map(([href, label]) => (
                  <li key={href}>
                    <a
                      href={href}
                      className="inline-flex min-h-11 items-center rounded-sm text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/60 sm:min-h-9"
                    >
                      {label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
      </footer>
    </>
  );
}
