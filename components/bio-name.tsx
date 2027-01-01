"use client";

import { Check } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import { Field } from "@/components/field";
import { panel } from "@/components/panel";
import { toast } from "@/components/toaster";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { answer } from "@/lib/answer";
import { checkNameFree, claimName, type NameCheck, type NameState } from "@/lib/bio/actions";
import { NAME_MAX, NAME_MIN } from "@/lib/bio/names-limits";
import { cn } from "cn";

/** Typing asks the server only after a pause of this length. */
const PAUSE_MS = 350;

function NameForm({ host, current = "", idea = "", button, onDone }: { host: string; current?: string; idea?: string; button: string; onDone?: () => void }) {
  const [name, setName] = useState(current || idea);
  const [check, setCheck] = useState<(NameCheck & { name: string }) | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState<NameState, FormData>(async (previous, data) => {
    const reply: NameState = await answer(claimName(previous, data));
    if (reply.ok) {
      if (reply.message) toast(reply.message);
      onDone?.();
    }
    return reply;
  }, {});
  useEffect(() => {
    if (state.at && !state.ok) form.current?.querySelector<HTMLInputElement>("[aria-invalid=true]")?.focus();
  }, [state.at, state.ok]);

  const typed = name.trim().replace(/^@/, "").toLowerCase();
  const ask = typed.length >= NAME_MIN && typed !== current;
  useEffect(() => {
    if (!ask) return;
    let old = false;
    const timer = setTimeout(async () => {
      const reply = await answer(checkNameFree(typed));
      // Without an answer there is nothing to say. Pressing the button asks again.
      if (!old && "free" in reply) setCheck({ ...reply, name: typed });
    }, PAUSE_MS);
    return () => {
      old = true;
      clearTimeout(timer);
    };
  }, [ask, typed]);
  const known = ask && check?.name === typed ? check : null;

  return (
    <form ref={form} action={action} noValidate className="space-y-5 text-left">
      <div>
        <Field
          name="name"
          label="Name of your page"
          prefix={`${host}/@`}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={NAME_MAX + 1}
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={known ? undefined : state.error}
          hint="Letters, numbers and hyphens. Everyone can see it, so leave out your email."
        />
        <div role="status" className="mt-2 min-h-6">
          {known ? (
            <p className={cn("flex items-start gap-2 font-medium text-pretty", known.free ? "text-trail" : "text-destructive")}>
              {known.free ? <Check aria-hidden="true" className="mt-1 size-4 shrink-0" /> : null}
              {known.message}
            </p>
          ) : ask && !pending ? (
            <p className="text-muted-foreground">Checking…</p>
          ) : null}
        </div>
        {known && known.others.length > 0 ? (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted-foreground">Free:</span>
            {known.others.map((other) => (
              <Button key={other} type="button" variant="outline" onClick={() => setName(other)} className="px-3">{other}</Button>
            ))}
          </div>
        ) : null}
      </div>
      {state.message && !state.ok ? <p role="alert" className="text-destructive">{state.message}</p> : null}
      <Button type="submit" size="lg" disabled={pending} className="w-full">
        {pending ? "Saving…" : button}
      </Button>
    </form>
  );
}

/** The first visit: nothing but the name is needed to begin. */
export const BioStart = ({ host, idea }: { host: string; idea: string }) => (
  <section aria-labelledby="choose-name" className={cn(panel, "mx-auto max-w-xl p-5 sm:p-8")}>
    <p className="text-sm text-muted-foreground">Step 1 of 4</p>
    <h2 id="choose-name" className="mt-1 text-2xl font-semibold tracking-tight">Choose a name</h2>
    <p className="mt-2 mb-6 text-pretty text-muted-foreground">
      It becomes the address of your page. Nobody sees the page until you publish it, and you can change the name later.
    </p>
    <NameForm host={host} idea={idea} button="Next: choose a look" />
  </section>
);

export function RenameDialog({ host, name, open, onOpenChange }: { host: string; name: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Change the name" description={`${host}/@${name}`}>
        <p className="mb-5 text-pretty">
          The old address leads to the new one, and nobody else can take it. You can change the name three times in 30 days.
        </p>
        <NameForm host={host} current={name} button="Change name" onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}
