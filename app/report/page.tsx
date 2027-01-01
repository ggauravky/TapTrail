import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { ReportForm } from "@/components/report-form";
import { LandingHeader } from "@/components/landing-header";
import { SiteFooter } from "@/components/site-footer";
import { panel } from "@/components/stats";
import { appHost } from "@/lib/links/short-url";
import { pageMetadata, pages } from "@/lib/pages";
import { cn } from "cn";

export const metadata: Metadata = pageMetadata(pages.report);

async function Form({ searchParams }: Pick<PageProps<"/report">, "searchParams">) {
  const { link } = await searchParams;
  return <ReportForm host={appHost()} link={typeof link === "string" ? link.slice(0, 300) : ""} />;
}

export default function ReportPage({ searchParams }: PageProps<"/report">) {
  return (
    <>
      <LandingHeader />
      <main id="main" className="mx-auto w-full max-w-xl flex-1 px-4 pt-3 pb-12 sm:pt-6 sm:pb-16">
        <Breadcrumbs page={pages.report} />
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">Report a link</h1>
        <p className="mt-2 mb-6 text-pretty text-muted-foreground">
          Tell us about a TapTrail link or page that is unsafe or breaks the rules. You don’t need an account, and we don’t
          store who sent the report. <Link href="/privacy" className="font-semibold text-foreground underline underline-offset-4">Privacy</Link>
        </p>
        <div className={cn(panel, "p-4 sm:p-6")}>
          <Suspense fallback={<div className="h-120" />}>
            <Form searchParams={searchParams} />
          </Suspense>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
