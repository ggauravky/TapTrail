import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHead } from "@/components/page-head";
import { LostTeam, NewTeam, TeamList } from "@/components/teams";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUserId } from "@/lib/auth";
import { myTeams } from "@/lib/teams/queries";
import { currentSpace } from "@/lib/teams/space";

export const metadata: Metadata = { title: "Teams" };

async function Teams({ searchParams }: Pick<PageProps<"/dashboard/teams">, "searchParams">) {
  const userId = await requireUserId();
  const [teams, space, { lost }] = await Promise.all([myTeams(userId), currentSpace(), searchParams]);
  return (
    <div className="space-y-8">
      {space === null ? <LostTeam /> : lost === "role" ? (
        <p role="status" className="rounded-xl border bg-muted px-5 py-4">Your role in this team does not include that page. Ask an owner if you need it.</p>
      ) : null}
      {teams.length > 0 ? <TeamList teams={teams} shown={space?.team?.id ?? null} /> : null}
      <NewTeam first={teams.length === 0} full={teams.length} />
    </div>
  );
}

export default function TeamsPage({ searchParams }: PageProps<"/dashboard/teams">) {
  return (
    <div className="mx-auto max-w-3xl">
      <PageHead title="Teams" text="Work on links together. A team has its own links, campaigns and QR codes. Your own links stay yours, and nobody in the team sees them." />
      <Suspense
        fallback={
          <div role="status">
            <span className="sr-only">Loading</span>
            <Skeleton className="h-80 w-full rounded-xl" />
          </div>
        }
      >
        <Teams searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
