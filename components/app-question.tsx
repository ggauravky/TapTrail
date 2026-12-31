"use client";

import { Check, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { inlineLink } from "@/components/text-page";
import { Button } from "@/components/ui/button";
import type { Scope } from "@/lib/mcp/scopes";
import { answerApp, type AnswerState } from "@/lib/sign-in/app-actions";
import type { AppRequest } from "@/lib/sign-in/app-request";

const may: Record<Scope, string> = {
  "links:read": "See your short links, their click numbers and their QR codes",
  "links:write": "Make short links for you, and turn your links off and on. It cannot delete them",
};

const problems: Record<NonNullable<AnswerState["problem"]>, React.ReactNode> = {
  expired: "This request is too old. Go back to your app and connect it again.",
  full: (
    <>
      Your account has too many connected apps. <Link href="/dashboard/assistants" target="_blank" className={inlineLink}>Disconnect one</Link>, then
      try again.
    </>
  ),
  paused: "TapTrail has paused new app connections for a short time. Nothing was connected. Try again later.",
  "other-account": "You are signed in with another account now. Load this page again to see which one.",
  failed: "That did not work. Try again in a moment.",
};

type Props = { app: Omit<AppRequest, "clientId">; query: string; person: string; email: string };

/** Asks whether an app may use the links of the person who is signed in. */
export function AppQuestion({ app, query, person, email }: Props) {
  const [state, send, pending] = useActionState<AnswerState, FormData>(answerApp, {});
  const [chosen, setChosen] = useState<"allow" | "cancel">("allow");
  useEffect(() => {
    if (state.url) window.location.assign(state.url);
  }, [state.url]);

  if (state.url) {
    return (
      <div role="status" className="text-center">
        <h1 className="text-3xl font-semibold tracking-tight text-balance">
          {state.allowed ? `${app.name} is connected` : `${app.name} was not connected`}
        </h1>
        <p className="mt-3 text-pretty text-muted-foreground">
          {state.allowed ? "Go back to the app to use it." : "It cannot see or change your links."} You can close this page.
        </p>
      </div>
    );
  }

  const busy = (which: typeof chosen) => pending && chosen === which;
  return (
    <form action={send}>
      <h1 className="text-center text-3xl font-semibold tracking-tight text-balance wrap-anywhere">Connect {app.name} to TapTrail?</h1>
      <p className="mt-3 text-center text-pretty text-muted-foreground">
        Allow this only if you just started it yourself{app.host ? "" : ". The app chose its own name"}.
      </p>
      <div className="mt-8 rounded-2xl border bg-card p-5 shadow-card">
        <h2 className="font-semibold">The app will be able to</h2>
        <ul className="mt-3 grid gap-3">
          {app.scopes.map((scope) => (
            <li key={scope} className="flex gap-3 text-pretty">
              <Check aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-trail" />
              {may[scope]}
            </li>
          ))}
        </ul>
        <dl className="mt-5 grid gap-3 border-t pt-5 text-sm">
          <Fact name="Your account">
            {email}{" "}
            <a href={`/sign-in?${query}`} className={`${inlineLink} inline-block`}>
              Use another account
            </a>
          </Fact>
          {app.host ? <Fact name="App from">{app.host}</Fact> : null}
          <Fact name="Then goes to">{app.back ?? "A program on this computer"}</Fact>
        </dl>
      </div>
      {state.problem ? (
        <p key={state.at} role="alert" className="mt-4 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-pretty">
          {problems[state.problem]}
        </p>
      ) : null}
      <input type="hidden" name="query" value={query} />
      <input type="hidden" name="person" value={person} />
      <div className="mt-6 grid grid-cols-2 gap-3">
        <Answer value="cancel" label="Cancel" busyLabel="Cancelling…" busy={busy("cancel")} pending={pending} choose={setChosen} variant="outline" />
        <Answer value="allow" label="Allow" busyLabel="Connecting…" busy={busy("allow")} pending={pending} choose={setChosen} />
      </div>
      <p className="mt-6 text-center text-sm text-pretty text-muted-foreground">
        The app stays connected until you disconnect it under Assistants in your dashboard.
      </p>
    </form>
  );
}

const Fact = ({ name, children }: { name: string; children: React.ReactNode }) => (
  <div className="grid gap-x-4 sm:grid-cols-[7rem_1fr]">
    <dt className="text-muted-foreground">{name}</dt>
    <dd className="wrap-anywhere">{children}</dd>
  </div>
);

type AnswerProps = {
  value: "allow" | "cancel";
  label: string;
  busyLabel: string;
  busy: boolean;
  pending: boolean;
  choose: (value: "allow" | "cancel") => void;
  variant?: "outline";
};

/** Keeps its place and the focus while the answer is on its way. */
function Answer({ value, label, busyLabel, busy, pending, choose, variant }: AnswerProps) {
  return (
    <Button
      type="submit"
      name="answer"
      value={value}
      size="lg"
      variant={variant}
      aria-disabled={pending}
      onClick={(event) => (pending ? event.preventDefault() : choose(value))}
      className="px-3 aria-disabled:cursor-progress"
    >
      {busy ? <LoaderCircle aria-hidden="true" className="size-5 animate-spin" /> : null}
      <span aria-live="polite">{busy ? busyLabel : label}</span>
    </Button>
  );
}
