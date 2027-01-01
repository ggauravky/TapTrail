import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/json-ld";
import { Ask } from "@/components/landing/ask";
import { BiggerJobs } from "@/components/landing/bigger-jobs";
import { BioPage } from "@/components/landing/bio-page";
import { Control } from "@/components/landing/control";
import { Developers } from "@/components/landing/developers";
import { FiveJobs } from "@/components/landing/five-jobs";
import { Hero } from "@/components/landing/hero";
import { IndexList } from "@/components/landing/index-list";
import { LastCall } from "@/components/landing/last-call";
import { CodeShape, wrap } from "@/components/landing/parts";
import { Print } from "@/components/landing/print";
import { Questions } from "@/components/landing/questions";
import { Safety } from "@/components/landing/safety";
import { Statistics } from "@/components/landing/statistics";
import { LandingHeader } from "@/components/landing-header";
import { SiteFooter } from "@/components/site-footer";
import { GUIDE_APPS } from "@/lib/keys/connect";
import { absolute, pageMetadata, pages, type PublicPage } from "@/lib/pages";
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

const guides: Record<(typeof GUIDE_APPS)[number], PublicPage> = {
  "Claude Code": pages.claudeCode,
  Codex: pages.codex,
  Antigravity: pages.antigravity,
  "Gemini app": pages.geminiApp,
};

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
      <LandingHeader floating />
      <main id="main" className="flex-1">
        {/* No part sits in a Suspense: React would send it hidden, and /#print would lead to nothing until a script ran. */}
        <Hero />

        <section aria-label="Apps with a guide" className="border-y bg-card">
          <div className={cn(wrap, "flex flex-col items-center gap-x-10 gap-y-2 py-6 text-center md:flex-row md:justify-center")}>
            <p className="text-muted-foreground">With guides for</p>
            <ul className="grid grid-cols-2 gap-x-8 text-lg font-semibold tracking-tight sm:flex">
              {GUIDE_APPS.map((app) => (
                <li key={app}>
                  <Link
                    href={guides[app].path as never}
                    prefetch={false}
                    className="inline-flex min-h-11 items-center rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/60"
                  >
                    {app}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <CodeShape />
        <FiveJobs />
        <Control />
        <Print />
        <BioPage />
        <Ask />
        <Statistics />
        <BiggerJobs />
        <Developers />
        <Safety />
        <IndexList />
        <Questions />
        <LastCall />
      </main>
      <SiteFooter />
    </>
  );
}
