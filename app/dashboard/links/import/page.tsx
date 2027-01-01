import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BackLink } from "@/components/back-link";
import { ImportFile } from "@/components/import-file";
import { LocalTime } from "@/components/local-time";
import { PageHead } from "@/components/page-head";
import { panel } from "@/components/panel";
import { Skeleton } from "@/components/ui/skeleton";
import { recentImports } from "@/lib/imports/queries";
import { requireSpace } from "@/lib/teams/space";
import { cn } from "cn";

export const metadata: Metadata = { title: "Upload links" };

const states = { waiting: "Not finished", done: "Done", stopped: "Stopped" } as const;
const help: [string, string][] = [
  ["destination", "The address the link opens. Every row needs one."],
  ["name", "The part after the slash. Leave it empty for a random one."],
  ["tags", "Up to 10, with commas between them."],
  ["expires_at", "When the link stops, as 2027-05-01 18:00 in your time zone."],
  ["click_limit", "How many clicks the link allows."],
];

async function Upload() {
  const space = await requireSpace("edit");
  const files = await recentImports(space.id);
  return (
    <div className="space-y-10">
      <ImportFile key={space.id} />
      <section>
        <h2 className="text-xl font-semibold">Columns</h2>
        <dl className="mt-3 divide-y border-y">
          {help.map(([name, text]) => (
            <div key={name} className="grid gap-x-6 py-3 sm:grid-cols-[9rem_1fr]">
              <dt className="font-semibold">{name}</dt>
              <dd className="text-pretty text-muted-foreground">{text}</dd>
            </div>
          ))}
        </dl>
      </section>
      {files.length > 0 ? (
        <section>
          <h2 className="text-xl font-semibold">Earlier uploads</h2>
          <ul className={cn(panel, "mt-3 divide-y")}>
            {files.map((file) => (
              <li key={file.id} className="relative px-4 py-4 transition-colors hover:bg-accent sm:px-5">
                <Link href={`/dashboard/links/import/${file.id}`} prefetch={false} className="font-semibold break-words outline-none after:absolute after:inset-0 focus-visible:after:ring-3 focus-visible:after:ring-ring/60">{file.fileName}</Link>
                <p className="text-sm text-muted-foreground tabular-nums">{states[file.state]}, {file.made} of {file.total} made, <LocalTime iso={file.createdAt} /></p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

export default function ImportPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <BackLink href="/dashboard/links">Links</BackLink>
      <PageHead title="Upload links" text="Make many links at once from a spreadsheet saved as CSV. Every address goes through the same safety checks as a single link." />
      <Suspense fallback={<div role="status"><span className="sr-only">Loading</span><Skeleton className="h-64 w-full rounded-2xl" /></div>}>
        <Upload />
      </Suspense>
    </div>
  );
}
