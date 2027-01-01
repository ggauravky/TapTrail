import type { Metadata } from "next";
import { Suspense } from "react";
import { count, Empty, LinkControls, LinkSummary, ListSkeleton, PageTitle } from "@/components/admin";
import { DismissPageReports, DismissReports } from "@/components/admin-controls";
import { PageControls, PageSummary } from "@/components/admin-pages";
import { LocalTime } from "@/components/local-time";
import { panel } from "@/components/stats";
import { requireAdmin } from "@/lib/admin/access";
import { openPageReports } from "@/lib/admin/pages";
import { openReports } from "@/lib/admin/queries";
import { reasonNames } from "@/lib/reports/reasons";
import { cn } from "cn";

export const metadata: Metadata = { title: "Reports" };

async function Queue() {
  await requireAdmin();
  const [cases, pages] = await Promise.all([openReports(), openPageReports()]);
  if (cases.length + pages.length === 0) {
    return <Empty title="Nothing to review">Reports from the public “Report a link” page appear here.</Empty>;
  }
  return (
    <ul className="space-y-4">
      {pages.map(({ page, reports }) => (
        <li key={page.id} className={cn(panel, "p-4 sm:p-5")}>
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
            <PageSummary page={page} />
            <div className="flex shrink-0 flex-wrap gap-2">
              <DismissPageReports pageId={page.id} name={page.name} />
              <PageControls page={page} />
            </div>
          </div>
          <h2 className="mt-4 border-t pt-4 font-semibold">{count(reports.length, "report")}</h2>
          <ul className="mt-2 space-y-3">
            {reports.map((report) => (
              <li key={report.id}>
                <p className="flex flex-wrap items-baseline gap-x-3">
                  <span className="font-semibold">{reasonNames[report.reason]}</span>
                  <span className="text-sm text-muted-foreground">
                    <LocalTime iso={report.createdAt.toISOString()} />
                  </span>
                </p>
                {report.details ? <p className="max-w-[75ch] break-words whitespace-pre-line">{report.details}</p> : null}
              </li>
            ))}
          </ul>
        </li>
      ))}
      {cases.map(({ link, reports }) => (
        <li key={link.id} className={cn(panel, "p-4 sm:p-5")}>
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
            <LinkSummary link={link} />
            <div className="flex shrink-0 flex-wrap gap-2">
              <DismissReports linkId={link.id} code={link.code} />
              <LinkControls link={link} />
            </div>
          </div>
          <h2 className="mt-4 border-t pt-4 font-semibold">{count(reports.length, "report")}</h2>
          <ul className="mt-2 space-y-3">
            {reports.map((report) => (
              <li key={report.id}>
                <p className="flex flex-wrap items-baseline gap-x-3">
                  <span className="font-semibold">{reasonNames[report.reason]}</span>
                  <span className="text-sm text-muted-foreground">
                    <LocalTime iso={report.createdAt.toISOString()} />
                  </span>
                </p>
                {report.details ? <p className="max-w-[75ch] break-words whitespace-pre-line">{report.details}</p> : null}
                {report.destination === link.destination ? null : (
                  <p className="text-sm break-all text-muted-foreground">Led to {report.destination} when reported</p>
                )}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}

export default function ReportsPage() {
  return (
    <>
      <PageTitle title="Reports">
        The longest waiting come first. Pages are above links. Disabling a page or link, or deleting a link, also closes its reports.
      </PageTitle>
      <Suspense fallback={<ListSkeleton />}>
        <Queue />
      </Suspense>
    </>
  );
}
