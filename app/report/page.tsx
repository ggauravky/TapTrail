import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ReportForm } from "@/components/report-form";
import { LandingHeader } from "@/components/landing-header";
import { panel } from "@/components/stats";
import { appHost } from "@/lib/links/short-url";
import { cn } from "cn";

export const metadata: Metadata = {
  title: "Report a link",
  description: "Tell TapTrail about a short link that is harmful or breaks the rules.",
};

async function Form({ searchParams }: Pick<PageProps<"/report">, "searchParams">) {
  const { link } = await searchParams;
  return <ReportForm host={appHost()} link={typeof link === "string" ? link.slice(0, 300) : ""} />;
}

export default function ReportPage({ searchParams }: PageProps<"/report">) {
  return (
    <>
      <LandingHeader />
      <main id="main" className="mx-auto w-full max-w-xl flex-1 px-4 py-8 sm:py-12">
        <h1 className="text-3xl font-bold tracking-tight">Report a link</h1>
        <p className="mt-2 mb-6 text-pretty text-muted-foreground">
          Tell us about a TapTrail link that is unsafe or breaks the rules. You don’t need an account, and we don’t
          store who sent the report. <Link href="/privacy" className="font-semibold text-foreground underline underline-offset-4">Privacy</Link>
        </p>
        <div className={cn(panel, "p-4 sm:p-6")}>
          <Suspense fallback={<div className="h-120" />}>
            <Form searchParams={searchParams} />
          </Suspense>
        </div>
      </main>
    </>
  );
}
