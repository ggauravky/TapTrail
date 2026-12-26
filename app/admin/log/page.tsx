import type { Metadata } from "next";
import { Suspense } from "react";
import { Empty, ListSkeleton, NextPage, one, PageTitle, rowList } from "@/components/admin";
import { LocalTime } from "@/components/local-time";
import { requireAdmin } from "@/lib/admin/access";
import { actionNames, type ActionName } from "@/lib/admin/log";
import { listActions } from "@/lib/admin/queries";

export const metadata: Metadata = { title: "Log" };

async function Log({ searchParams }: Pick<PageProps<"/admin/log">, "searchParams">) {
  await requireAdmin();
  const { rows, next } = await listActions(one((await searchParams).before));
  if (rows.length === 0) return <Empty title="Nothing logged yet">Every change an admin makes is written here.</Empty>;
  return (
    <>
      <ol className={rowList}>
        {rows.map((row) => (
          <li key={row.id} className="px-4 py-3 sm:px-5">
            <p>
              {actionNames[row.action as ActionName] ?? row.action}{" "}
              <strong className="break-all">{row.target}</strong>
            </p>
            {row.reason ? <p className="max-w-[75ch] break-words">{row.reason}</p> : null}
            <p className="flex flex-wrap gap-x-4 text-sm text-muted-foreground">
              <span className="break-all">{row.adminEmail}</span>
              <LocalTime iso={row.at.toISOString()} />
            </p>
          </li>
        ))}
      </ol>
      {next ? <NextPage path="/admin/log" params={{ before: next }} label="Older entries" /> : null}
    </>
  );
}

export default function LogPage({ searchParams }: PageProps<"/admin/log">) {
  return (
    <>
      <PageTitle title="Log">Who changed what, and when. Entries cannot be edited here.</PageTitle>
      <Suspense fallback={<ListSkeleton />}>
        <Log searchParams={searchParams} />
      </Suspense>
    </>
  );
}
