"use client";

import { Check, Copy, KeyRound, Link2 } from "lucide-react";
import { useActionState, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useBrowserCheck } from "@/components/browser-check";
import { Field } from "@/components/field";
import { LocalDate, LocalTime } from "@/components/local-time";
import { toast } from "@/components/toaster";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { useCopy } from "@/components/use-copy";
import { answer } from "@/lib/answer";
import { createKey, revokeKey, setConnected, type KeyState } from "@/lib/keys/actions";
import { commandFor } from "@/lib/keys/connect";
import { KEY_NAME_MAX, KEYS_MAX } from "@/lib/keys/limits";
import type { ConnectionItem, KeyItem } from "@/lib/keys/queries";

const card = "rounded-xl border bg-card p-5 shadow-card sm:p-6";

function KeyMark() {
  return (
    <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-trail-tint text-trail">
      <KeyRound aria-hidden="true" className="size-5" />
    </span>
  );
}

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
    <section className={`${card} space-y-5 border-trail`}>
      <div className="flex gap-4">
        <KeyMark />
        <div className="min-w-0">
          <h2 ref={title} tabIndex={-1} className="text-xl font-semibold outline-none">
            Copy your key for “{name}” now
          </h2>
          <p className="mt-1 text-pretty text-muted-foreground">
            TapTrail shows it only this once. Anyone who has it can use your links, so treat it like a password.
          </p>
        </div>
      </div>
      <CopyRow label="API key" text={value} what="Key" />
      <CopyRow
        label="Command for Claude Code"
        text={commandFor(endpoint, value)}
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
      <h2 className="text-xl font-semibold">Make a key</h2>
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
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-xl font-semibold">Your keys</h2>
        <p className="text-muted-foreground tabular-nums">
          {keys.length} of {KEYS_MAX}
        </p>
      </div>
      <ul className="mt-3 divide-y rounded-xl border bg-card shadow-card">
        {keys.map((item) => (
          <li key={item.id} className="flex items-center gap-3 px-4 py-4 sm:gap-4 sm:px-5">
            <KeyMark />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{item.name}</p>
              <p className="text-sm text-muted-foreground">
                <span className="sr-only">Ends in </span>
                <code>
                  <span aria-hidden="true">tt_…</span>
                  {item.ending}
                </code>
                <span className="block sm:ml-3 sm:inline">
                  {item.lastUsedAt ? (
                    <>
                      Last used <LocalTime iso={item.lastUsedAt} />
                    </>
                  ) : (
                    <>
                      Made <LocalDate iso={item.createdAt} />, not used yet
                    </>
                  )}
                </span>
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

function DisconnectDialog({ item, close }: { item: ConnectionItem | null; close: () => void }) {
  const [pending, start] = useTransition();
  const disconnect = () =>
    start(async () => {
      if (!item) return;
      const reply = await answer(setConnected(item.id, false));
      if (reply.message) toast(reply.message, reply.ok ? "done" : "error");
      if (reply.ok) close();
    });
  return (
    <Dialog open={item !== null} onOpenChange={(next) => (next || pending ? undefined : close())}>
      <DialogContent title={`Disconnect “${item?.name ?? ""}”?`} description="It loses access to your links at once">
        <p className="text-pretty">
          Links it made keep working. The app stays off, even if it signs in again, until you allow it here.
        </p>
        <div className="mt-6 grid grid-cols-2 gap-2">
          <Button variant="outline" size="lg" disabled={pending} onClick={close}>
            Cancel
          </Button>
          <Button variant="destructive" size="lg" disabled={pending} onClick={disconnect}>
            {pending ? "Disconnecting…" : "Disconnect"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function AllowButton({ item }: { item: ConnectionItem }) {
  const [pending, start] = useTransition();
  const allow = () =>
    start(async () => {
      const reply = await answer(setConnected(item.id, true));
      if (reply.message) toast(reply.message, reply.ok ? "done" : "error");
    });
  return (
    <Button variant="outline" disabled={pending} onClick={allow} aria-label={`Allow ${item.name} again`}>
      {pending ? "Allowing…" : "Allow again"}
    </Button>
  );
}

function ConnectionList({ connections }: { connections: ConnectionItem[] }) {
  const [leaving, setLeaving] = useState<ConnectionItem | null>(null);
  return (
    <section>
      <h2 className="text-xl font-semibold">Connected apps</h2>
      <p className="mt-1 text-pretty text-muted-foreground">
        These apps signed in with your account. An app chooses its own name, so disconnect any you do not know.
      </p>
      <ul className="mt-3 divide-y rounded-xl border bg-card shadow-card">
        {connections.map((item) => (
          <li key={item.id} className="flex items-center gap-3 px-4 py-4 sm:gap-4 sm:px-5">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-trail-tint text-trail">
              <Link2 aria-hidden="true" className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold break-words">{item.name}</p>
              <p className="text-sm text-muted-foreground">
                {!item.connected ? (
                  "Disconnected"
                ) : item.lastUsedAt ? (
                  <>
                    Last used <LocalTime iso={item.lastUsedAt} />
                  </>
                ) : (
                  <>
                    Connected <LocalDate iso={item.createdAt} />
                  </>
                )}
              </p>
            </div>
            {item.connected ? (
              <Button variant="outline" onClick={() => setLeaving(item)} aria-label={`Disconnect ${item.name}`}>
                Disconnect
              </Button>
            ) : (
              <AllowButton item={item} />
            )}
          </li>
        ))}
      </ul>
      <DisconnectDialog item={leaving} close={() => setLeaving(null)} />
    </section>
  );
}

const apps = [
  { id: "code", label: "Claude Code" },
  { id: "app", label: "Claude app" },
  { id: "other", label: "Other apps" },
] as const;

const steps: Record<(typeof apps)[number]["id"], ReactNode[]> = {
  code: [
    "Make a key above. The command that comes with it already holds the key.",
    "Run that command in your terminal. If you saved only the key, put it into the command below.",
    <>
      Start Claude Code and type <code>/mcp</code> to see that TapTrail is connected.
    </>,
  ],
  app: [
    "Make a key above and copy it.",
    "Open Connectors, select Add, then “Add custom connector”, and enter the address below.",
    "For the sign-in choose “API key”, enter your key and send it as “Authorization: Bearer”.",
  ],
  other: [
    "Add a remote MCP server with the address below. Some apps call it a custom connector or custom app.",
    "If the app opens a sign-in page, sign in to TapTrail. Read the name of the app, what it asks for and where it sends you, then allow it. You need no key.",
    "If the app asks for a header instead, make a key above and set Authorization to “Bearer”, a space and your key.",
  ],
};

function ConnectApp({ endpoint }: { endpoint: string }) {
  const [app, setApp] = useState<(typeof apps)[number]["id"]>("code");
  return (
    <section>
      <h2 className="text-xl font-semibold">Connect an app</h2>
      <div className={`${card} mt-3`}>
        <fieldset className="grid grid-cols-3 gap-1 rounded-full bg-muted p-1">
          <legend className="sr-only">Your app</legend>
          {apps.map(({ id, label }) => (
            <label
              key={id}
              className="flex min-h-11 cursor-pointer items-center justify-center rounded-full px-1 text-center text-sm font-semibold text-muted-foreground transition-colors duration-150 has-checked:bg-card has-checked:text-foreground has-checked:shadow-card has-focus-visible:ring-3 has-focus-visible:ring-ring/60 sm:text-base"
            >
              <input type="radio" name="app" checked={app === id} onChange={() => setApp(id)} className="sr-only" />
              {label}
            </label>
          ))}
        </fieldset>
        <ol className="mt-6 space-y-4">
          {steps[app].map((step, index) => (
            <li key={index} className="flex gap-3">
              <span
                aria-hidden="true"
                className="grid size-7 shrink-0 place-items-center rounded-full bg-trail-tint text-sm font-semibold text-trail"
              >
                {index + 1}
              </span>
              <span className="max-w-[62ch] min-w-0 pt-0.5 text-pretty">{step}</span>
            </li>
          ))}
        </ol>
        <div className="mt-6 border-t pt-5">
          {app === "code" ? (
            <CopyRow key="command" label="Command" text={commandFor(endpoint)} what="Command" />
          ) : (
            <CopyRow key="address" label="Server address" text={endpoint} what="Address" />
          )}
        </div>
      </div>
    </section>
  );
}

const examples = [
  "Shorten this link, it’s my portfolio",
  "How many clicks did my portfolio link get this week?",
  "Make a QR code for my menu link",
  "Turn off my old event link",
];

function Examples() {
  return (
    <section>
      <h2 className="text-xl font-semibold">What you can ask</h2>
      <p className="mt-1 text-pretty text-muted-foreground">
        Write as you normally would. An assistant can make links and turn them on or off, but it cannot delete them.
      </p>
      <ul className="mt-3 grid gap-x-8 sm:grid-cols-2">
        {examples.map((text) => (
          <li key={text} className="border-t py-3 text-pretty">
            “{text}”
          </li>
        ))}
      </ul>
    </section>
  );
}

type Props = { keys: KeyItem[]; connections: ConnectionItem[]; endpoint: string };

export function ApiKeys({ keys, connections, endpoint }: Props) {
  const [state, action, pending] = useActionState<KeyState, FormData>(
    (previous, data) => answer(createKey(previous, data)),
    {},
  );
  /** The reply whose key was saved. Only this page ever holds the key, and only until then. */
  const [saved, setSaved] = useState<number>();
  const fresh = state.key && state.at !== saved ? state.key : null;

  return (
    <div className="space-y-10">
      {fresh ? (
        <NewKey name={state.name ?? ""} value={fresh} endpoint={endpoint} done={() => setSaved(state.at)} />
      ) : keys.length < KEYS_MAX ? (
        <CreateForm action={action} state={state} pending={pending} />
      ) : (
        <p className={card}>You have {KEYS_MAX} keys, which is the limit. Revoke one to make another.</p>
      )}
      {keys.length > 0 ? <KeyList keys={keys} /> : null}
      {connections.length > 0 ? <ConnectionList connections={connections} /> : null}
      <ConnectApp endpoint={endpoint} />
      <Examples />
    </div>
  );
}
