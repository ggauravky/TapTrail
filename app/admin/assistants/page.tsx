import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { count, Empty, ListSkeleton, NextPage, one, PageTitle, rowList, SearchBar, textLink } from "@/components/admin";
import { AssistantUse, tokens } from "@/components/assistant-use";
import { StatsSkeleton } from "@/components/links-states";
import { LocalTime } from "@/components/local-time";
import { RangePicker } from "@/components/stats";
import { requireAdmin } from "@/lib/admin/access";
import { getAssistantOverview, listAssistantUsers } from "@/lib/admin/assistants";
import { parseRange } from "@/lib/stats/series";

export const metadata: Metadata = { title: "Assistants" };
const path = "/admin/assistants";
const number = new Intl.NumberFormat("en");

type Props = Pick<PageProps<"/admin/assistants">, "searchParams">;

async function Overview({ searchParams }: Props) {
  await requireAdmin();
  const range = parseRange((await searchParams).days);
  const { keys, ...use } = await getAssistantOverview(range);
  return (
    <section aria-labelledby="use" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="use" className="text-2xl font-semibold tracking-tight">Use</h2>
        <RangePicker path={path} range={range} />
      </div>
      <AssistantUse
        use={use}
        range={range}
        first={[
          { label: "People with a key", value: number.format(keys.people), note: count(keys.active, "active key") },
          { label: "Used one in 7 days", value: number.format(keys.week), note: "People, whatever period is chosen" },
        ]}
      />
    </section>
  );
}

async function People({ searchParams }: Props) {
  await requireAdmin();
  const params = await searchParams;
  const range = parseRange(params.days);
  const days = String(range);
  const q = one(params.q);
  const page = Math.min(Math.max(Math.trunc(Number(one(params.page))) || 1, 1), 1000);
  const { users, more } = await listAssistantUsers(range, q, page);
  return (
    <section aria-labelledby="people" className="space-y-3">
      <div>
        <h2 id="people" className="text-2xl font-semibold tracking-tight">People</h2>
        <p className="mt-1 text-muted-foreground">Everyone who made a key, by estimated tokens in the last {range} days.</p>
      </div>
      <SearchBar path={path} label="Search people" placeholder="Search by email, name or user ID" query={q} keep={{ days }} />
      {users.length === 0 ? (
        <Empty title={q ? "Nobody found" : "Nobody has made a key yet"}>
          {q ? "Only people who made an API key are listed here." : "People make keys on their Assistants page."}
        </Empty>
      ) : (
        <ul className={rowList}>
          {users.map((user) => (
            <li key={user.id} className="flex items-center gap-4 px-4 py-3 sm:px-5">
              <div className="min-w-0 flex-1">
                <Link
                  href={`${path}/${encodeURIComponent(user.id)}?days=${days}` as never}
                  className={`${textLink} text-[1.0625rem] font-semibold break-all`}
                >
                  {user.email ?? user.id}
                </Link>
                <p className="mt-0.5 flex flex-wrap gap-x-4 text-sm text-muted-foreground tabular-nums">
                  <span>{count(user.calls, "call")}</span>
                  <span>{count(user.links, "link")} made</span>
                  <span>{count(user.keys, "active key")}</span>
                  <span>{user.lastUsed ? <>Last used <LocalTime iso={user.lastUsed} /></> : "Never used"}</span>
                </p>
              </div>
              <p className="shrink-0 text-right tabular-nums">
                <span className="block font-semibold">{user.tokens > 0 ? tokens(user.tokens) : "0"}</span>
                <span className="block text-sm text-muted-foreground">tokens</span>
              </p>
            </li>
          ))}
        </ul>
      )}
      {more ? <NextPage path={path} params={{ q, days, page: String(page + 1) }} label="More people" /> : null}
    </section>
  );
}

export default function AssistantsPage({ searchParams }: PageProps<"/admin/assistants">) {
  return (
    <>
      <PageTitle title="Assistants">
        What AI assistants do with people’s links. Only numbers are kept, never the text of a request.
      </PageTitle>
      <div className="space-y-10">
        <Suspense fallback={<StatsSkeleton />}>
          <Overview searchParams={searchParams} />
        </Suspense>
        <Suspense fallback={<ListSkeleton />}>
          <People searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}
