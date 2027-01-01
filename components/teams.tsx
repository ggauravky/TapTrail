"use client";

import { ChevronRight, UsersRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState, useTransition } from "react";
import { Field } from "@/components/field";
import { panel } from "@/components/panel";
import { useSwitchSpace } from "@/components/space-menu";
import { toast } from "@/components/toaster";
import { Button } from "@/components/ui/button";
import { answer } from "@/lib/answer";
import { acceptInvite, createTeam, type TeamState } from "@/lib/teams/actions";
import type { MyTeam } from "@/lib/teams/queries";
import { roles, TEAM_NAME_MAX, TEAMS_MAX } from "@/lib/teams/roles";
import { chooseSpace, PERSONAL } from "@/lib/teams/shown";
import { cn } from "cn";

/** Shown to people whose chosen team is gone. Puts them back to their own links, and says so. */
export function LostTeam() {
  const router = useRouter();
  const [back, setBack] = useState(false);
  return (
    <section role="alert" className="rounded-xl border border-destructive/40 bg-card px-5 py-4">
      <h2 className="font-semibold">You are not in that team any more</h2>
      <p className="mt-1 text-pretty text-muted-foreground">Someone removed you, or the team was closed. Your own links are as they were.</p>
      <Button
        className="mt-4"
        disabled={back}
        onClick={() => {
          setBack(true);
          chooseSpace(PERSONAL);
          router.push("/dashboard");
          router.refresh();
        }}
      >
        Go to your own links
      </Button>
    </section>
  );
}

export function OpenTeam({ id, name }: { id: string; name: string }) {
  const [open, pending] = useSwitchSpace();
  return <Button size="lg" disabled={pending} onClick={() => open(id, name)}>{pending ? "Opening…" : "Open its links"}</Button>;
}

export function TeamList({ teams, shown }: { teams: MyTeam[]; shown: string | null }) {
  return (
    <ul className={cn(panel, "divide-y overflow-hidden")}>
      {teams.map((team) => (
        <li key={team.id}>
          <Link href={`/dashboard/teams/${team.id}`} className="flex min-h-18 items-center gap-4 px-4 py-3 outline-none transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:ring-inset sm:px-5">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-trail-tint text-trail">
              <UsersRound aria-hidden="true" className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[1.0625rem] font-semibold">{team.name}</span>
              <span className="block text-sm text-muted-foreground">You are {team.role === "OWNER" ? "an owner" : team.role === "EDITOR" ? "an editor" : "a viewer"}{team.id === shown ? ", and you see its links now" : ""}</span>
            </span>
            <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function NewTeam({ first, full }: { first: boolean; full: number }) {
  const router = useRouter();
  const [name, setName] = useState("");
  // One key for each form, so a second tap, or a reply that got lost, makes no second team.
  const [requestKey] = useState(() => (typeof crypto === "undefined" ? "" : crypto.randomUUID()));
  const [state, action, pending] = useActionState(async (_: TeamState, data: FormData): Promise<TeamState> => {
    data.set("requestKey", requestKey);
    return answer(createTeam(_, data));
  }, {} as TeamState);
  useEffect(() => {
    if (!state.ok || !state.id) return;
    toast(`${state.name} is ready. Invite the first person.`);
    router.push(`/dashboard/teams/${state.id}`);
  }, [state, router]);

  return (
    <section className={cn(panel, "p-5 sm:p-6")}>
      <h2 className="text-xl font-semibold">{first ? "Make your first team" : "Make another team"}</h2>
      {full >= TEAMS_MAX ? (
        <p className="mt-2 text-muted-foreground">You are in {TEAMS_MAX} teams, and that is the most. Leave one to make another.</p>
      ) : (
        <form action={action} noValidate className="mt-4 space-y-5">
          <Field name="name" label="Name of the team" placeholder="Riverside Café" autoComplete="off" maxLength={TEAM_NAME_MAX} value={name} onChange={(event) => setName(event.target.value)} error={state.error} />
          {state.message ? <p role="alert" className="text-destructive">{state.message}</p> : null}
          <Button type="submit" size="lg" disabled={pending || state.ok} className="w-full sm:w-auto">{pending || state.ok ? "Making the team…" : "Make team"}</Button>
        </form>
      )}
      <h3 className="mt-7 font-semibold">What people can do</h3>
      <dl className="mt-2 divide-y">
        {Object.values(roles).map((role) => (
          <div key={role.name} className="gap-4 py-2.5 sm:flex">
            <dt className="w-20 shrink-0 font-medium">{role.name}</dt>
            <dd className="text-pretty text-muted-foreground">{role.does}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function JoinTeam({ code }: { code: string }) {
  const [open] = useSwitchSpace();
  const [pending, start] = useTransition();
  const [problem, setProblem] = useState("");
  const [done, setDone] = useState(false);
  const join = () =>
    start(async () => {
      const reply = await answer(acceptInvite(code));
      if (!reply.ok || !reply.id) return setProblem(reply.message ?? "TapTrail could not save this. Try again in a moment.");
      setDone(true);
      open(reply.id, reply.name ?? "the team");
    });
  return (
    <>
      <Button size="lg" disabled={pending || done} onClick={join}>{pending || done ? "Joining…" : "Join the team"}</Button>
      {problem ? <p role="alert" className="mx-auto mt-4 max-w-[48ch] text-destructive">{problem}</p> : null}
    </>
  );
}
