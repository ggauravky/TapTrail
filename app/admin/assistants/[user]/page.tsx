import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Badge, count, rowList, textLink } from "@/components/admin";
import { AssistantUse, tokens } from "@/components/assistant-use";
import { StatsSkeleton } from "@/components/links-states";
import { LocalDate, LocalTime } from "@/components/local-time";
import { RangePicker } from "@/components/stats";
import { requireAdmin } from "@/lib/admin/access";
import { getAssistantUser } from "@/lib/admin/assistants";
import { isUserId } from "@/lib/admin/people";
import { parseRange } from "@/lib/stats/series";
import { cn } from "cn";

export const metadata: Metadata = { title: "Assistant use" };
const number = new Intl.NumberFormat("en");

async function Use({ params, searchParams }: PageProps<"/admin/assistants/[user]">) {
  await requireAdmin();
  const id = decodeURIComponent((await params).user);
  const range = parseRange((await searchParams).days);
  const data = isUserId(id) ? await getAssistantUser(id, range) : null;
  if (!data) notFound();
  const { person, blocked, deleted, left, keys, ...use } = data;
  const active = keys.filter((key) => !key.revoked).length;
  const lastUsed = keys.map((key) => key.lastUsed).filter((time) => time !== null).sort().at(-1);

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="flex flex-wrap items-center gap-x-3 gap-y-1 text-3xl leading-tight font-semibold tracking-tight sm:text-4xl">
            <span className="min-w-0 break-all">{person?.email ?? id}</span>
            {blocked ? <Badge alert>Blocked</Badge> : null}
            {deleted ? <Badge>Deleted</Badge> : null}
          </h1>
          <p className="mt-2 text-muted-foreground">
            <Link href={`/admin/links?owner=${encodeURIComponent(id)}`} className={cn(textLink, "underline")}>
              Show this person’s links
            </Link>
          </p>
        </div>
        <RangePicker path={`/admin/assistants/${encodeURIComponent(id)}`} range={range} />
      </div>

      <AssistantUse
        use={use}
        range={range}
        first={[
          {
            label: "Active keys",
            value: number.format(active),
            note: lastUsed ? <>Last used <LocalTime iso={lastUsed} /></> : "Never used",
          },
          {
            label: "New links left today",
            value: left ? number.format(left.left) : "Not available",
            note: left ? `Of ${number.format(left.limit)} a day through assistants` : "Redis did not answer",
          },
        ]}
      />

      <section aria-labelledby="keys" className="space-y-3">
        <h2 id="keys" className="text-2xl font-semibold tracking-tight">Keys</h2>
        <ul className={rowList}>
          {keys.map((key) => (
            <li key={key.id} className="flex items-center gap-4 px-4 py-3 sm:px-5">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="min-w-0 font-semibold break-words">{key.name}</span>
                  {key.revoked ? <Badge>{key.signedIn ? "Disconnected" : "Revoked"}</Badge> : null}
                </p>
                <p className="mt-0.5 flex flex-wrap gap-x-4 text-sm text-muted-foreground tabular-nums">
                  <span>
                    {key.signedIn ? "Signs in, no key" : <>Ends in <code>{key.ending}</code></>}
                  </span>
                  {key.app ? <span>{key.app}</span> : null}
                  <span>{count(key.calls, "call")}</span>
                  <span>
                    Made <LocalDate iso={key.created} />
                  </span>
                  <span>{key.lastUsed ? <>Last used <LocalTime iso={key.lastUsed} /></> : "Never used"}</span>
                </p>
              </div>
              <p className="shrink-0 text-right tabular-nums">
                <span className="block font-semibold">{key.tokens > 0 ? tokens(key.tokens) : "0"}</span>
                <span className="block text-sm text-muted-foreground">tokens</span>
              </p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export default function AssistantUserPage(props: PageProps<"/admin/assistants/[user]">) {
  return (
    <>
      <p className="mb-4">
        <Link href="/admin/assistants" className={cn(textLink, "font-semibold text-muted-foreground")}>
          Back to all assistants
        </Link>
      </p>
      <Suspense fallback={<StatsSkeleton />}>
        <Use {...props} />
      </Suspense>
    </>
  );
}
