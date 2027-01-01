"use client";

import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useBrowserCheck } from "@/components/browser-check";
import { CopyButton } from "@/components/copy-button";
import { Field } from "@/components/field";
import { CopyRow, KeyMark } from "@/components/key-parts";
import { LocalDate, LocalTime } from "@/components/local-time";
import { panel } from "@/components/panel";
import { toast } from "@/components/toaster";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { answer } from "@/lib/answer";
import { createToken, revokeToken, type TokenState } from "@/lib/api/actions";
import { LIFETIMES, NEW_LINKS_PER_DAY, PER_DAY, PER_MINUTE, TOKEN_NAME_MAX, TOKENS_MAX } from "@/lib/api/limits";
import type { TokenItem } from "@/lib/api/queries";
import { apiPrompt } from "@/lib/docs/api-prompt";
import { shownSpace } from "@/lib/teams/shown";
import { cn } from "cn";

const number = new Intl.NumberFormat("en");
const lifetimes: [string, string][] = LIFETIMES.map((days) => [String(days), days === 0 ? "No end" : days === 365 ? "1 year" : `${days} days`]);

function NewToken({ name, value, endpoint, done }: { name: string; value: string; endpoint: string; done: () => void }) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []);
  return (
    <section className={cn(panel, "space-y-5 border-trail p-5 sm:p-6")}>
      <div className="flex gap-4">
        <KeyMark />
        <div className="min-w-0">
          <h2 ref={title} tabIndex={-1} className="text-xl font-semibold break-words outline-none">Copy your key for “{name}” now</h2>
          <p className="mt-1 text-pretty text-muted-foreground">
            TapTrail shows it only this once. Keep it on a server, never in a web page or an app that others can open.
          </p>
        </div>
      </div>
      <CopyRow label="API key" text={value} what="Key" />
      <CopyRow label="Try it in a terminal" text={`curl ${endpoint}/me -H "Authorization: Bearer ${value}"`} what="Command" />
      <Button size="lg" onClick={done} className="w-full sm:w-auto">I saved the key</Button>
    </section>
  );
}

function CreateForm({ action, state, pending, team }: { action: (data: FormData) => void; state: TokenState; pending: boolean; team: string | null }) {
  const check = useBrowserCheck(pending);
  const { reset } = check;
  // Controlled, because React empties a form after every reply.
  const [name, setName] = useState("");
  const [access, setAccess] = useState("read");
  const [days, setDays] = useState("90");
  const form = useRef<HTMLFormElement>(null);
  const seen = useRef(state.at);
  useEffect(() => {
    if (!state.at || state.at === seen.current) return;
    seen.current = state.at;
    reset();
    if (state.error) form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [state, reset]);

  return (
    <section className={cn(panel, "p-5 sm:p-6")}>
      <h2 className="text-xl font-semibold">Make a key</h2>
      <form
        ref={form}
        action={(data) => {
          data.set("space", shownSpace());
          action(data);
        }}
        onSubmit={check.used}
        noValidate
        className="mt-5 space-y-5"
      >
        <Field name="name" label="Name" placeholder="Website backend" hint="One key for each program, so you can revoke one without the others." autoComplete="off" maxLength={TOKEN_NAME_MAX} value={name} onChange={(event) => setName(event.target.value)} error={state.error} />
        <fieldset>
          <legend className="mb-2 font-semibold">What it may do{team ? ` in ${team}` : ""}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {(
              [["read", "Read", "See links, campaigns and their numbers."], ["write", "Read and write", "Also make, change and delete links."]] as const
            ).map(([value, label, text]) => (
              <label key={value} className="flex cursor-pointer gap-3 rounded-xl border border-input bg-background p-4 transition-colors hover:bg-accent has-checked:border-trail has-checked:bg-trail-tint has-focus-visible:ring-3 has-focus-visible:ring-ring/60">
                <input type="radio" name="access" value={value} checked={access === value} onChange={() => setAccess(value)} className="mt-1 size-4 accent-trail" />
                <span>
                  <span className="block font-semibold">{label}</span>
                  <span className="block text-sm text-pretty text-muted-foreground">{text}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="space-y-2">
          <Label htmlFor="days" className="text-base font-semibold">Works for</Label>
          <Select id="days" name="days" value={days} onChange={setDays} options={lifetimes} className="h-12 w-full max-w-none bg-background text-base font-normal" />
          {days === "0" ? <p className="text-sm text-pretty text-muted-foreground">If such a key gets out, it works until you notice and revoke it.</p> : null}
        </div>
        {check.widget}
        {state.message ? <p role="alert" className="text-destructive">{state.message}</p> : null}
        <Button type="submit" size="lg" disabled={pending || check.waiting} className="w-full sm:w-auto">
          {pending ? "Making the key…" : check.waiting ? "Checking your browser…" : "Make key"}
        </Button>
      </form>
    </section>
  );
}

function RevokeDialog({ item, close }: { item: TokenItem | null; close: () => void }) {
  const [pending, start] = useTransition();
  const revoke = () =>
    start(async () => {
      if (!item) return;
      const reply = await answer(revokeToken(item.id));
      if (reply.message) toast(reply.message, reply.ok ? "done" : "error");
      if (reply.ok) close();
    });
  return (
    <Dialog open={item !== null} onOpenChange={(next) => (next || pending ? undefined : close())}>
      <DialogContent title={`Revoke “${item?.name ?? ""}”?`} description={`The key that ends in ${item?.ending ?? ""}`}>
        <p className="text-pretty">Programs with this key lose access at once, and you cannot undo it. Links they made keep working.</p>
        <div className="mt-6 grid grid-cols-2 gap-2">
          <Button variant="outline" size="lg" disabled={pending} onClick={close}>Cancel</Button>
          <Button variant="destructive" size="lg" disabled={pending} onClick={revoke}>{pending ? "Revoking…" : "Revoke"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function TokenList({ tokens }: { tokens: TokenItem[] }) {
  const [revoking, setRevoking] = useState<TokenItem | null>(null);
  return (
    <section>
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-xl font-semibold">Your keys</h2>
        <p className="text-muted-foreground tabular-nums">{tokens.filter((item) => !item.expired).length} of {TOKENS_MAX}</p>
      </div>
      <ul className={cn(panel, "mt-3 divide-y")}>
        {tokens.map((item) => (
          <li key={item.id} className="flex items-start gap-3 px-4 py-4 sm:items-center sm:gap-4 sm:px-5">
            <KeyMark />
            <div className="min-w-0 flex-1">
              <p className="font-semibold break-words">{item.name}</p>
              <p className="text-sm text-muted-foreground">
                <span className="sr-only">Ends in </span>
                <code><span aria-hidden="true">ttapi_…</span>{item.ending}</code>
                {item.canWrite ? ", reads and writes" : ", only reads"}
              </p>
              <p className="text-sm text-pretty text-muted-foreground">
                {item.expired ? (
                  <span className="font-semibold text-destructive">Expired. Make a new key and put it in your program.</span>
                ) : (
                  <>
                    {item.expiresAt ? <>Works until <LocalDate iso={item.expiresAt} />. </> : "Has no end. "}
                    {item.lastUsedAt ? (
                      <>
                        Last used <LocalTime iso={item.lastUsedAt} />, {number.format(item.requests)} {item.requests === 1 ? "request" : "requests"} in 30 days
                        {item.errors > 0 ? `, ${number.format(item.errors)} with an error` : ""}.
                      </>
                    ) : (
                      "Not used yet."
                    )}
                  </>
                )}
              </p>
            </div>
            <Button variant="outline" onClick={() => setRevoking(item)} aria-label={`Revoke ${item.name}`}>Revoke</Button>
          </li>
        ))}
      </ul>
      <RevokeDialog item={revoking} close={() => setRevoking(null)} />
    </section>
  );
}

const textLink = "inline-flex min-h-11 items-center gap-1 rounded-sm font-semibold underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/60";

export function ApiTokens({ tokens, endpoint, team }: { tokens: TokenItem[]; endpoint: string; team: string | null }) {
  const [state, action, pending] = useActionState<TokenState, FormData>((previous, data) => answer(createToken(previous, data)), {});
  /** The reply whose key was saved. Only this page ever holds the key, and only until then. */
  const [saved, setSaved] = useState<number>();
  const fresh = state.key && state.at !== saved ? state.key : null;
  const full = tokens.filter((item) => !item.expired).length >= TOKENS_MAX;
  return (
    <div className="space-y-10">
      {fresh ? (
        <NewToken name={state.name ?? ""} value={fresh} endpoint={endpoint} done={() => setSaved(state.at)} />
      ) : full ? (
        <p className={cn(panel, "p-5 text-pretty text-muted-foreground")}>You have {TOKENS_MAX} keys, which is the most. Revoke one to make another.</p>
      ) : (
        <CreateForm action={action} state={state} pending={pending} team={team} />
      )}
      {tokens.length > 0 ? <TokenList tokens={tokens} /> : null}
      <section className={cn(panel, "p-5 sm:p-6")}>
        <h2 className="text-xl font-semibold">Let an AI agent add it to your project</h2>
        <p className="mt-1 text-pretty text-muted-foreground">
          Paste this prompt into Claude Code, Cursor, Codex or another coding agent. It reads the API by itself, writes the code and tells you where your
          key belongs. The prompt does not hold your key, so keep that out of the chat.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2">
          <CopyButton text={apiPrompt(endpoint)} label="Copy prompt" className="border bg-background hover:bg-accent" />
          <a href="/docs/api.md" target="_blank" rel="noreferrer" className={textLink}>What the agent reads <ArrowUpRight aria-hidden="true" className="size-4" /></a>
        </div>
      </section>
      <section>
        <h2 className="text-xl font-semibold">What you need to know</h2>
        <dl className="mt-3 divide-y border-y">
          {[
            ["Address", <code key="code" className="break-all">{endpoint}</code>],
            ["Requests", `${PER_MINUTE} a minute for each key, and ${number.format(PER_DAY)} a day together`],
            ["New links", `${NEW_LINKS_PER_DAY} a day, together with those that AI assistants make`],
            ["Checks", "Every address goes through the same safety checks as on the website"],
          ].map(([label, text]) => (
            <div key={label as string} className="grid gap-x-6 py-3 sm:grid-cols-[9rem_1fr]">
              <dt className="font-semibold">{label}</dt>
              <dd className="text-pretty text-muted-foreground">{text}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 flex flex-wrap gap-x-6">
          <Link href="/docs/api" prefetch={false} className={textLink}>Read the documentation</Link>
          <a href="/api/v1/openapi.json" target="_blank" rel="noreferrer" className={textLink}>OpenAPI file <ArrowUpRight aria-hidden="true" className="size-4" /></a>
        </p>
      </section>
    </div>
  );
}
