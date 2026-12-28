"use client";

import { Check, Copy } from "lucide-react";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useBrowserCheck } from "@/components/browser-check";
import { Field } from "@/components/field";
import { LocalDate, LocalTime } from "@/components/local-time";
import { toast } from "@/components/toaster";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { useCopy } from "@/components/use-copy";
import { answer } from "@/lib/answer";
import { createKey, revokeKey, type KeyState } from "@/lib/keys/actions";
import { KEY_NAME_MAX, KEYS_MAX } from "@/lib/keys/limits";
import type { KeyItem } from "@/lib/keys/queries";

const card = "rounded-xl border bg-card p-5 shadow-card sm:p-6";

function CopyRow({ label, text, what }: { label: string; text: string; what: string }) {
  const [copied, copy] = useCopy(text, what);
  return (
    <div>
      <p className="font-semibold">{label}</p>
      <div className="mt-1 flex items-start gap-2">
        <code className="min-h-11 min-w-0 flex-1 rounded-lg border bg-background px-3 py-2.5 text-sm break-all sm:min-h-10 sm:py-2">
          {text}
        </code>
        <Button variant="outline" size="icon" onClick={copy} aria-label={copied ? `${what} copied` : `Copy ${what.toLowerCase()}`}>
          {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
        </Button>
      </div>
    </div>
  );
}

function NewKey({ name, value, endpoint, done }: { name: string; value: string; endpoint: string; done: () => void }) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []);
  return (
    <section className={`${card} space-y-5`}>
      <div>
        <h2 ref={title} tabIndex={-1} className="text-xl font-bold outline-none">
          Copy your key for “{name}” now
        </h2>
        <p className="mt-1 text-pretty text-muted-foreground">
          TapTrail shows it only this once. Anyone who has it can use your links, so treat it like a password.
        </p>
      </div>
      <CopyRow label="API key" text={value} what="Key" />
      <CopyRow
        label="Command for Claude Code"
        text={`claude mcp add --transport http --scope user taptrail ${endpoint} --header "Authorization: Bearer ${value}"`}
        what="Command"
      />
      <Button size="lg" onClick={done} className="w-full sm:w-auto">
        I saved the key
      </Button>
    </section>
  );
}

function CreateForm({ action, state, pending }: { action: (data: FormData) => void; state: KeyState; pending: boolean }) {
  const check = useBrowserCheck(pending);
  const { reset } = check;
  // Controlled, because React empties a form after every reply.
  const [name, setName] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const seen = useRef(state.at);

  useEffect(() => {
    if (!state.at || state.at === seen.current) return;
    seen.current = state.at;
    reset();
    if (state.error) form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [state, reset]);

  return (
    <section className={card}>
      <h2 className="text-xl font-bold">Make a key</h2>
      <form ref={form} action={action} onSubmit={check.used} noValidate className="mt-4 space-y-5">
        <Field
          name="name"
          label="Name"
          placeholder="Claude on my laptop"
          hint="Use one key for each app, so you can revoke one without the others."
          autoComplete="off"
          maxLength={KEY_NAME_MAX}
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={state.error}
        />
        {check.widget}
        {state.message ? (
          <p role="alert" className="text-destructive">
            {state.message}
          </p>
        ) : null}
        <Button type="submit" size="lg" disabled={pending || check.waiting} className="w-full sm:w-auto">
          {pending ? "Making the key…" : check.waiting ? "Checking your browser…" : "Make key"}
        </Button>
      </form>
    </section>
  );
}

function RevokeDialog({ item, close }: { item: KeyItem | null; close: () => void }) {
  const [pending, start] = useTransition();
  const revoke = () =>
    start(async () => {
      if (!item) return;
      const reply = await answer(revokeKey(item.id));
      if (reply.message) toast(reply.message, reply.ok ? "done" : "error");
      if (reply.ok) close();
    });
  return (
    <Dialog open={item !== null} onOpenChange={(next) => (next || pending ? undefined : close())}>
      <DialogContent title={`Revoke “${item?.name ?? ""}”?`} description={`The key that ends in ${item?.ending ?? ""}`}>
        <p className="text-pretty">
          Apps with this key lose access at once, and you cannot undo it. Links they made keep working.
        </p>
        <div className="mt-6 grid grid-cols-2 gap-2">
          <Button variant="outline" size="lg" disabled={pending} onClick={close}>
            Cancel
          </Button>
          <Button variant="destructive" size="lg" disabled={pending} onClick={revoke}>
            {pending ? "Revoking…" : "Revoke"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function KeyList({ keys }: { keys: KeyItem[] }) {
  const [revoking, setRevoking] = useState<KeyItem | null>(null);
  return (
    <section>
      <h2 className="text-xl font-bold">
        Your keys <span className="font-normal text-muted-foreground">{keys.length} of {KEYS_MAX}</span>
      </h2>
      <ul className="mt-3 divide-y rounded-xl border bg-card shadow-card">
        {keys.map((item) => (
          <li key={item.id} className="flex items-center gap-4 px-5 py-4">
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{item.name}</p>
              <p className="text-sm text-muted-foreground">
                Ends in <code>{item.ending}</code>. Made <LocalDate iso={item.createdAt} />.{" "}
                {item.lastUsedAt ? (
                  <>
                    Last used <LocalTime iso={item.lastUsedAt} />.
                  </>
                ) : (
                  "Not used yet."
                )}
              </p>
            </div>
            <Button variant="outline" onClick={() => setRevoking(item)} aria-label={`Revoke ${item.name}`}>
              Revoke
            </Button>
          </li>
        ))}
      </ul>
      <RevokeDialog item={revoking} close={() => setRevoking(null)} />
    </section>
  );
}

export function ApiKeys({ keys, endpoint }: { keys: KeyItem[]; endpoint: string }) {
  const [state, action, pending] = useActionState<KeyState, FormData>(
    (previous, data) => answer(createKey(previous, data)),
    {},
  );
  /** The reply whose key was saved. Only this page ever holds the key, and only until then. */
  const [saved, setSaved] = useState<number>();
  const fresh = state.key && state.at !== saved ? state.key : null;

  return (
    <div className="space-y-8">
      {fresh ? (
        <NewKey name={state.name ?? ""} value={fresh} endpoint={endpoint} done={() => setSaved(state.at)} />
      ) : keys.length < KEYS_MAX ? (
        <CreateForm action={action} state={state} pending={pending} />
      ) : (
        <p className={card}>You have {KEYS_MAX} keys, which is the limit. Revoke one to make another.</p>
      )}
      {keys.length > 0 ? <KeyList keys={keys} /> : null}
      <section className="max-w-[68ch]">
        <h2 className="text-xl font-bold">Connect an app</h2>
        <div className="mt-3 space-y-4 text-pretty">
          <p>
            <strong>Claude Code:</strong> make a key, then run the command that comes with it.
          </p>
          <p>
            <strong>Claude app:</strong> open Connectors, select Add, then “Add custom connector”, and enter the address
            below. For the sign-in choose “API key”, enter your key and send it as “Authorization: Bearer”.
          </p>
          <p>
            <strong>Other apps:</strong> any app that can use a remote MCP server with an Authorization header works.
          </p>
          <CopyRow label="Server address" text={endpoint} what="Address" />
        </div>
      </section>
    </div>
  );
}
