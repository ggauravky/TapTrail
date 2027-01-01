import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { BackLink } from "@/components/back-link";
import { ImportProgress } from "@/components/import-progress";
import { PageHead } from "@/components/page-head";
import { panel } from "@/components/panel";
import { Skeleton } from "@/components/ui/skeleton";
import { importProblems, readProgress } from "@/lib/imports/queries";
import { canEdit, requireSpace } from "@/lib/teams/space";
import { cn } from "cn";

export const metadata: Metadata = { title: "Upload" };

type Props = PageProps<"/dashboard/links/import/[id]">;

async function Upload({ params, searchParams }: Props) {
  const [space, { id }, { go }] = await Promise.all([requireSpace(), params, searchParams]);
  const progress = z.uuid().safeParse(id).success ? await readProgress(space.id, id) : null;
  if (!progress) notFound();
  const problems = progress.failed > 0 ? await importProblems(id) : [];
  return (
    <>
      <PageHead title={<span className="break-words">{progress.fileName}</span>} />
      <div className="space-y-10">
        <ImportProgress key={id} first={progress} go={go === "1" && progress.state === "waiting" && canEdit(space)} canEdit={canEdit(space)} />
        {problems.length > 0 ? (
          <section>
            <h2 className="text-xl font-semibold">Rows with a problem</h2>
            <p className="mt-1 text-pretty text-muted-foreground">Correct them in your file, delete the others there, and upload it again.</p>
            <ol className={cn(panel, "mt-3 divide-y")}>
              {problems.map((row) => (
                <li key={row.line} className="grid gap-x-4 px-4 py-3 sm:grid-cols-[4.5rem_1fr] sm:px-5">
                  <span className="text-sm text-muted-foreground tabular-nums sm:pt-0.5">Row {row.line}</span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold" title={row.destination}>{row.destination || "No address"}</p>
                    <p className="text-sm text-pretty text-destructive">{row.problem}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        ) : null}
      </div>
    </>
  );
}

export default function ImportResultPage(props: Props) {
  return (
    <div className="mx-auto max-w-3xl">
      <BackLink href="/dashboard/links/import">Upload links</BackLink>
      <Suspense fallback={<div role="status"><span className="sr-only">Loading</span><Skeleton className="h-64 w-full rounded-2xl" /></div>}>
        <Upload {...props} />
      </Suspense>
    </div>
  );
}
