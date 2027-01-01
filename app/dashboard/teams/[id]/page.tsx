import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BackLink } from "@/components/back-link";
import { MessagePanel } from "@/components/message-panel";
import { TeamPage } from "@/components/team-page";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUserId } from "@/lib/auth";
import { readTeam } from "@/lib/teams/queries";
import { currentSpace } from "@/lib/teams/space";

export const metadata: Metadata = { title: "Team" };

async function Team({ params }: Pick<PageProps<"/dashboard/teams/[id]">, "params">) {
  const userId = await requireUserId();
  const [team, space] = await Promise.all([readTeam(userId, (await params).id), currentSpace()]);
  if (!team) {
    return (
      <MessagePanel title="You are not in this team" text="Someone may have removed you, or the team was closed. An owner can invite you again.">
        <Link href="/dashboard/teams" className={buttonVariants({ size: "lg" })}>See your teams</Link>
      </MessagePanel>
    );
  }
  return <TeamPage key={`${team.id}${team.role}`} team={team} open={space?.team?.id === team.id} />;
}

export default function OneTeamPage({ params }: PageProps<"/dashboard/teams/[id]">) {
  return (
    <div className="mx-auto max-w-3xl">
      <BackLink href="/dashboard/teams">Teams</BackLink>
      <Suspense
        fallback={
          <div role="status">
            <span className="sr-only">Loading</span>
            <Skeleton className="mb-8 h-12 w-64 rounded-lg" />
            <Skeleton className="h-96 w-full rounded-xl" />
          </div>
        }
      >
        <Team params={params} />
      </Suspense>
    </div>
  );
}
