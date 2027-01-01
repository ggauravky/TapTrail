import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Badge, count, Empty, ListSkeleton, NextPage, one, PageTitle, rowList, SearchBar, Tabs, textLink } from "@/components/admin";
import { MakeOwner, TeamSwitch } from "@/components/admin-controls";
import { LocalDate, LocalTime } from "@/components/local-time";
import { requireAdmin } from "@/lib/admin/access";
import { searchTeams, type AdminTeam } from "@/lib/admin/teams";
import { roles } from "@/lib/teams/roles";
import { cn } from "cn";

export const metadata: Metadata = { title: "Teams" };
const path = "/admin/teams";
const summary = "flex min-h-11 w-fit cursor-pointer list-none items-center gap-1 rounded-sm [&::-webkit-details-marker]:hidden font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/60 sm:min-h-8";
const arrow = <ChevronRight aria-hidden="true" className="-ml-1 size-4 text-muted-foreground transition-transform group-open/list:rotate-90" />;

function Team({ team }: { team: AdminTeam }) {
  const list = encodeURIComponent(team.id);
  return (
    <li className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:gap-4 sm:px-5">
      <div className="min-w-0 flex-1">
        <h2 className="flex flex-wrap items-center gap-2 text-[1.0625rem] font-semibold">
          <span className="min-w-0 break-words">{team.name}</span>
          {team.state === "open" ? null : <Badge alert={team.state === "blocked"}>{team.state === "blocked" ? "Blocked" : "Closed"}</Badge>}
        </h2>
        <p className="mt-0.5 flex flex-wrap gap-x-4 text-sm text-muted-foreground tabular-nums">
          <Link href={`/admin/links?owner=${list}`} className={cn(textLink, "underline")}>{count(team.links, "link")}</Link>
          <span>{count(team.clicks, "click")}</span>
          <span>{count(team.keys, "API key")}</span>
          <span>{count(team.openInvites, "open invite")}</span>
          <span>Made <LocalDate iso={team.made} /></span>
        </p>
        <details className="group/list mt-1">
          <summary className={summary}>{arrow}{count(team.members.length, "member")}</summary>
          <ul className="mt-1 space-y-2 border-l-2 pl-3">
            {team.members.map((member) => (
              <li key={member.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Link href={`/admin/users/${encodeURIComponent(member.id)}`} className={cn(textLink, "break-all underline")}>{member.email}</Link>
                <span className="text-sm text-muted-foreground">{roles[member.role].name}</span>
                {member.role === "OWNER" || team.state === "closed" ? null : <MakeOwner team={team.id} id={member.id} email={member.email} />}
              </li>
            ))}
          </ul>
        </details>
        <details className="group/list">
          <summary className={summary}>{arrow}Last changes</summary>
          <ol className="mt-1 space-y-2 border-l-2 pl-3 text-sm">
            {team.history.map((event) => (
              <li key={event.id} className="wrap-anywhere">
                {event.who} {event.did}{event.detail ? `: ${event.detail}` : ""} <span className="text-muted-foreground"><LocalTime iso={event.at} /></span>
              </li>
            ))}
          </ol>
        </details>
      </div>
      <div className="shrink-0"><TeamSwitch id={team.id} name={team.name} blocked={team.state === "blocked"} /></div>
    </li>
  );
}

async function Teams({ searchParams }: Pick<PageProps<"/admin/teams">, "searchParams">) {
  await requireAdmin();
  const params = await searchParams;
  const q = one(params.q);
  const wanted = one(params.show);
  const show = wanted === "blocked" || wanted === "closed" ? wanted : "";
  const { teams, total, next } = await searchTeams(q, show || "all", one(params.before));
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBar path={path} label="Search teams" placeholder="Search by name or a member’s email" query={q} keep={{ show }} />
        <Tabs label="Show" path={path} params={{ q }} name="show" current={show} options={[["", "All"], ["blocked", "Blocked"], ["closed", "Closed"]]} />
      </div>
      <p className="mb-4 text-muted-foreground">{count(total, "team")} in all.</p>
      {teams.length === 0 ? <Empty title="No teams found" /> : <ul className={rowList}>{teams.map((team) => <Team key={team.id} team={team} />)}</ul>}
      {next ? <NextPage path={path} params={{ q, show, before: next }} label="Older teams" /> : null}
    </>
  );
}

export default function AdminTeamsPage({ searchParams }: PageProps<"/admin/teams">) {
  return (
    <>
      <PageTitle title="Teams">Blocking a team stops its links and API keys. To stop new teams and invites for everyone, use the switch under Security.</PageTitle>
      <Suspense fallback={<ListSkeleton />}>
        <Teams searchParams={searchParams} />
      </Suspense>
    </>
  );
}
