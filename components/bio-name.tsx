"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Field } from "@/components/field";
import { panel } from "@/components/panel";
import { toast } from "@/components/toaster";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { answer } from "@/lib/answer";
import { claimName, type NameState } from "@/lib/bio/actions";
import { NAME_MAX } from "@/lib/bio/names-limits";
import { cn } from "cn";

function NameForm({ host, current = "", button, onDone }: { host: string; current?: string; button: string; onDone?: () => void }) {
  const [name, setName] = useState(current);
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
  return (
    <form ref={form} action={action} noValidate className="space-y-5 text-left">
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
        error={state.error}
        hint="Letters, numbers and hyphens. Everyone can see it, so leave out your email."
      />
      {state.message && !state.ok ? <p role="alert" className="text-destructive">{state.message}</p> : null}
      <Button type="submit" size="lg" disabled={pending} className="w-full">
        {pending ? "Saving…" : button}
      </Button>
    </form>
  );
}

/** The first visit: nothing but the name is needed to begin. */
export const BioStart = ({ host }: { host: string }) => (
  <section className={cn(panel, "mx-auto max-w-xl p-5 sm:p-8")}>
    <h2 className="text-2xl font-semibold tracking-tight">Choose a name</h2>
    <p className="mt-2 mb-6 text-pretty text-muted-foreground">
      It becomes the address of your page. Nobody sees the page until you publish it, and you can change the name later.
    </p>
    <NameForm host={host} button="Make my page" />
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
