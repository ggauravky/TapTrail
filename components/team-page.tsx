"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Field } from "@/components/field";
import { Initial } from "@/components/initial";
import { CopyRow } from "@/components/key-parts";
import { LocalDate, LocalTime } from "@/components/local-time";
import { PageHead } from "@/components/page-head";
import { panel } from "@/components/panel";
import { useSwitchSpace } from "@/components/space-menu";
import { toast } from "@/components/toaster";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { answer } from "@/lib/answer";
import { changeRole, closeTeam, inviteMember, leaveTeam, removeMember, renameTeam, type TeamState, withdrawInvite } from "@/lib/teams/actions";
import type { TeamView } from "@/lib/teams/queries";
import { INVITE_DAYS, MEMBERS_MAX, type Role, roles, TEAM_NAME_MAX } from "@/lib/teams/roles";
import { chooseSpace, PERSONAL } from "@/lib/teams/shown";
import { cn } from "cn";

const roleOptions: [string, string][] = Object.entries(roles).map(([role, { name }]) => [role, name]);
const title = "text-xl font-semibold";

/** Runs a change, shows what it says, and answers whether it worked. */
function useChange() {
  const [pending, start] = useTransition();
  const go = (run: () => Promise<TeamState>, after?: () => void) =>
    start(async () => {
      const reply = await answer(run());
      if (reply.message) toast(reply.message, reply.ok ? "done" : "error");
      if (reply.ok) after?.();
    });
  return [pending, go] as const;
}

function Ask({ open, close, title, text, button, busy, run, disabled, children }: {
  open: boolean; close: () => void; title: string; text: string; button: string; busy: string; run: () => Promise<TeamState>; disabled?: boolean; children?: React.ReactNode;
}) {
  const [pending, go] = useChange();
  return (
    <Dialog open={open} onOpenChange={(next) => (next || pending ? undefined : close())}>
      <DialogContent title={title}>
        <p className="text-pretty">{text}</p>
        {children}
        <div className="mt-6 grid grid-cols-2 gap-2">
          <Button variant="outline" size="lg" disabled={pending} onClick={close}>Cancel</Button>
          <Button variant="destructive" size="lg" disabled={pending || disabled} onClick={() => go(run, close)}>{pending ? busy : button}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Members({ team }: { team: TeamView }) {
  const owner = team.role === "OWNER";
  const [removing, setRemoving] = useState<TeamView["members"][number] | null>(null);
  const [pending, go] = useChange();
  return (
    <section>
      <div className="flex items-baseline justify-between gap-4">
        <h2 className={title}>Members</h2>
        <p className="text-muted-foreground tabular-nums">{team.members.length} of {MEMBERS_MAX}</p>
      </div>
      <ul className={cn(panel, "mt-3 divide-y overflow-hidden")}>
        {team.members.map((member) => (
          <li key={member.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3 sm:px-5">
            <Initial name={member.name} email="" className="size-10" />
            <div className="min-w-0 flex-1 basis-40">
              <p className="font-semibold break-words">{member.name}{member.you ? " (you)" : ""}</p>
              {member.email && member.email !== member.name ? <p className="text-sm wrap-anywhere text-muted-foreground">{member.email}</p> : null}
              <p className="text-sm text-muted-foreground">Since <LocalDate iso={member.joined} /></p>
            </div>
            {owner ? (
              <div className="flex items-center gap-2">
                <Select label={`Role of ${member.name}`} value={member.role} disabled={pending} options={roleOptions} onChange={(role) => go(() => changeRole(team.id, member.id, role))} />
                {member.you ? null : <Button variant="danger" aria-label={`Remove ${member.name}`} onClick={() => setRemoving(member)}>Remove</Button>}
              </div>
            ) : (
              <p className="font-medium">{roles[member.role].name}</p>
            )}
          </li>
        ))}
      </ul>
      <Ask
        open={removing !== null}
        close={() => setRemoving(null)}
        title={`Remove ${removing?.name ?? ""}?`}
        text="They lose access at once, and API keys they made for the team stop. The links they made stay in the team."
        button="Remove"
        busy="Removing…"
        run={() => removeMember(team.id, removing?.id ?? "")}
      />
    </section>
  );
}

function Invites({ team }: { team: TeamView }) {
  const [state, action, pending] = useActionState((before: TeamState, data: FormData): Promise<TeamState> => answer(inviteMember(team.id, before, data)), {} as TeamState);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<string>("EDITOR");
  const [closed, setClosed] = useState<number | undefined>();
  const [busy, go] = useChange();
  const ready = useRef<HTMLHeadingElement>(null);
  const fresh = state.ok && state.link && state.at !== closed;
  useEffect(() => {
    if (fresh) ready.current?.focus();
  }, [fresh, state.at]);

  return (
    <section>
      {fresh ? (
        <div className={cn(panel, "space-y-4 border-trail p-5 sm:p-6")}>
          <div>
            <h2 ref={ready} tabIndex={-1} className={cn(title, "outline-none")}>Send this link to {state.email}</h2>
            <p className="mt-1 text-pretty text-muted-foreground">TapTrail sends no email, and shows the link only this once. It works one time, for {INVITE_DAYS} days, and only for the Google account with this address.</p>
          </div>
          <CopyRow label="Invite link" text={state.link!} what="Link" />
          <Button size="lg" className="w-full sm:w-auto" onClick={() => { setClosed(state.at); setEmail(""); }}>I copied the link</Button>
        </div>
      ) : (
        <form action={action} noValidate className={cn(panel, "space-y-5 p-5 sm:p-6")}>
          <h2 className={title}>Invite someone</h2>
          <Field name="email" type="email" inputMode="email" label="Their Google email address" placeholder="maya@example.com" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} error={state.error} />
          <div className="space-y-2">
            <Label htmlFor="role" className="text-base font-semibold">Role</Label>
            <Select id="role" name="role" value={role} onChange={setRole} options={roleOptions} className="h-12 w-full max-w-none bg-background text-base font-normal" />
            <p className="text-sm text-pretty text-muted-foreground">{roles[role as Role].does}</p>
          </div>
          {state.message ? <p role="alert" className="text-destructive">{state.message}</p> : null}
          <Button type="submit" size="lg" disabled={pending} className="w-full sm:w-auto">{pending ? "Making the link…" : "Make invite link"}</Button>
        </form>
      )}
      {team.invites.length > 0 ? (
        <>
          <h3 className="mt-6 font-semibold">Open invites</h3>
          <ul className={cn(panel, "mt-2 divide-y overflow-hidden")}>
            {team.invites.map((invite) => (
              <li key={invite.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-5">
                <div className="min-w-0 flex-1 basis-48">
                  <p className="font-medium wrap-anywhere">{invite.email}</p>
                  <p className="text-sm text-muted-foreground">{roles[invite.role].name}, until <LocalDate iso={invite.until} /></p>
                </div>
                <Button variant="outline" disabled={busy} aria-label={`Withdraw the invite for ${invite.email}`} onClick={() => go(() => withdrawInvite(team.id, invite.id))}>Withdraw</Button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}

function Rename({ team }: { team: TeamView }) {
  const [name, setName] = useState(team.name);
  const [state, action, pending] = useActionState(async (before: TeamState, data: FormData): Promise<TeamState> => {
    const reply = await answer(renameTeam(team.id, before, data));
    if (reply.ok) toast("Name saved.");
    return reply;
  }, {} as TeamState);
  return (
    <form action={action} noValidate className="p-5 sm:p-6">
      <Field name="name" label="Name of the team" autoComplete="off" maxLength={TEAM_NAME_MAX} value={name} onChange={(event) => setName(event.target.value)} error={state.error} />
      {state.message ? <p role="alert" className="mt-3 text-destructive">{state.message}</p> : null}
      <Button type="submit" variant="outline" className="mt-4" disabled={pending || name.trim() === team.name}>{pending ? "Saving…" : "Save name"}</Button>
    </form>
  );
}

function Leaving({ team }: { team: TeamView }) {
  const router = useRouter();
  const [asked, setAsked] = useState<"leave" | "close" | null>(null);
  const [typed, setTyped] = useState("");
  const owner = team.role === "OWNER";
  const last = owner && team.members.filter((member) => member.role === "OWNER").length === 1;
  const close = () => {
    setAsked(null);
    setTyped("");
  };
  const out = async (run: Promise<TeamState>) => {
    const reply = await run;
    if (reply.ok) {
      chooseSpace(PERSONAL);
      router.push("/dashboard/teams");
    }
    return reply;
  };
  return (
    <>
      <div className="p-5 sm:p-6">
        <h3 className="font-semibold">Leave team</h3>
        <p className="mt-1 mb-4 text-pretty text-muted-foreground">{last ? "You are the only owner. Make someone else an owner first, or close the team." : "You lose access to its links. What you made stays in the team."}</p>
        <Button variant="danger" disabled={last} onClick={() => setAsked("leave")}>Leave team</Button>
      </div>
      {owner ? (
        <div className="p-5 sm:p-6">
          <h3 className="font-semibold">Close team</h3>
          <p className="mt-1 mb-4 text-pretty text-muted-foreground">All links and QR codes of the team stop working for everyone, and their names stay taken. You cannot undo this.</p>
          <Button variant="danger" onClick={() => setAsked("close")}>Close team</Button>
        </div>
      ) : null}
      <Ask open={asked === "leave"} close={close} title={`Leave ${team.name}?`} text="You lose access at once. An owner can invite you again." button="Leave" busy="Leaving…" run={() => out(leaveTeam(team.id))} />
      <Ask
        open={asked === "close"}
        close={close}
        title={`Close ${team.name}?`}
        text={`${team.links === 1 ? "Its 1 link stops" : `Its ${new Intl.NumberFormat("en").format(team.links)} links stop`} working for everyone, printed QR codes too. Every member loses access. This cannot be undone.`}
        button="Close team"
        busy="Closing…"
        disabled={typed.trim().toLowerCase() !== team.name.toLowerCase()}
        run={() => out(closeTeam(team.id, typed))}
      >
        <Label htmlFor="confirm-close" className="mt-5">Type “{team.name}” to confirm</Label>
        <Input id="confirm-close" value={typed} onChange={(event) => setTyped(event.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} className="mt-2" />
      </Ask>
    </>
  );
}

export function TeamPage({ team, open }: { team: TeamView; open: boolean }) {
  const [change, pending] = useSwitchSpace();
  const owner = team.role === "OWNER";
  return (
    <>
      <PageHead title={<span className="break-words">{team.name}</span>} text={`You are ${owner ? "an owner" : team.role === "EDITOR" ? "an editor" : "a viewer"}. ${open ? "You see the links of this team now." : ""}`}>
        {open ? null : <Button size="lg" disabled={pending} onClick={() => change(team.id, team.name)}>{pending ? "Opening…" : "Open its links"}</Button>}
      </PageHead>
      <div className="space-y-10">
        {team.blocked ? <p role="alert" className="rounded-xl border border-destructive/40 bg-card px-5 py-4">TapTrail blocked this team, so its links do not work and nobody can make new ones.</p> : null}
        <Members team={team} />
        {owner ? <Invites team={team} /> : null}
        <section>
          <h2 className={title}>Settings</h2>
          <div className={cn(panel, "mt-3 divide-y")}>
            {owner ? <Rename key={team.name} team={team} /> : null}
            <Leaving team={team} />
          </div>
        </section>
        {owner ? (
          <section>
            <h2 className={title}>History</h2>
            <p className="mt-1 text-muted-foreground">The last 30 changes. Only owners see this.</p>
            <ol className={cn(panel, "mt-3 divide-y")}>
              {team.history.map((event) => (
                <li key={event.id} className="px-4 py-3 sm:px-5">
                  <p className="break-words"><strong className="font-semibold">{event.who}</strong> {event.did}</p>
                  <p className="text-sm wrap-anywhere text-muted-foreground">{event.detail ? <>{event.detail}<br /></> : null}<LocalTime iso={event.at} /></p>
                </li>
              ))}
            </ol>
          </section>
        ) : null}
      </div>
    </>
  );
}
