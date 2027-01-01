import { createHash } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SignOutButtons } from "@/components/account-actions";
import { LocalDate } from "@/components/local-time";
import { MessagePanel } from "@/components/message-panel";
import { JoinTeam, OpenTeam } from "@/components/teams";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth";
import { signInPath } from "@/lib/sign-in/paths";
import { readInvite } from "@/lib/teams/queries";
import { roles } from "@/lib/teams/roles";

export const metadata: Metadata = { title: "Join a team", referrer: "no-referrer" };

async function Invite({ params }: Pick<PageProps<"/dashboard/teams/join/[code]">, "params">) {
  const { code } = await params;
  const user = await requireUser(signInPath(`/dashboard/teams/join/${code}`));
  const invite = await readInvite(user.id, user.email, createHash("sha256").update(code).digest("hex"));
  if (!invite) {
    return (
      <MessagePanel title="This invite no longer works" text="It was used, withdrawn or has run out. Ask an owner of the team for a new one.">
        <Link href="/dashboard" className={buttonVariants({ size: "lg" })}>Go to your dashboard</Link>
      </MessagePanel>
    );
  }
  if (invite.member) {
    return (
      <MessagePanel title={`You are in ${invite.team}`} text="You accepted this invite already.">
        <OpenTeam id={invite.member} name={invite.team} />
      </MessagePanel>
    );
  }
  if (!invite.yours) {
    return (
      <MessagePanel title="This invite is for another account" text={`It was made for ${invite.invited}, and you are signed in as ${invite.you}. Sign out, then open the link again with the invited Google account.`}>
        <div className="flex justify-center"><SignOutButtons /></div>
      </MessagePanel>
    );
  }
  return (
    <MessagePanel title={`Join ${invite.team}?`} text={`You would be ${invite.role === "VIEWER" ? "a viewer" : invite.role === "EDITOR" ? "an editor" : "an owner"}. ${roles[invite.role].does} Owners see your name and email address, and everyone in the team sees your name.`}>
      <JoinTeam code={code} />
      <p className="mt-5 text-sm text-muted-foreground">This invite works until <LocalDate iso={invite.until} />.</p>
    </MessagePanel>
  );
}

export default function JoinPage({ params }: PageProps<"/dashboard/teams/join/[code]">) {
  return (
    <div className="mx-auto max-w-3xl">
      <Suspense
        fallback={
          <div role="status">
            <span className="sr-only">Loading</span>
            <Skeleton className="h-96 w-full rounded-2xl" />
          </div>
        }
      >
        <Invite params={params} />
      </Suspense>
    </div>
  );
}
