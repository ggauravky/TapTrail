"use client";

import { Check, Copy, Pencil } from "lucide-react";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import { setLinkActive, updateDestination, type FormState } from "@/lib/links/actions";

export function CopyButton({ url }: { url: string }) {
  const [result, setResult] = useState<"copied" | "failed" | null>(null);

  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => setResult(null), 2500);
    return () => clearTimeout(timer);
  }, [result]);

  return (
    <>
      <Button
        className="h-11 gap-2 px-4"
        onClick={() =>
          navigator.clipboard.writeText(url).then(
            () => setResult("copied"),
            () => setResult("failed"),
          )
        }
      >
        {result === "copied" ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
        {result === "copied" ? "Copied" : "Copy link"}
      </Button>
      <span role="status" className={result === "failed" ? "text-destructive" : "sr-only"}>
        {result === "failed" ? "Copying was blocked. Select the link instead." : null}
        {result === "copied" ? "Link copied" : null}
      </span>
    </>
  );
}

export function ActiveToggle({ id, active }: { id: string; active: boolean }) {
  const [pending, start] = useTransition();
  const [reply, setReply] = useState<FormState>({});

  return (
    <>
      <Button
        variant="outline"
        className="h-11 px-4"
        disabled={pending}
        onClick={() => start(async () => setReply(await setLinkActive(id, !active)))}
      >
        {pending ? "Saving…" : active ? "Turn off" : "Turn on"}
      </Button>
      <span role="status" className={reply.ok ? "text-muted-foreground" : "text-destructive"}>
        {reply.message}
      </span>
    </>
  );
}

export function DestinationEditor({ id, destination }: { id: string; destination: string }) {
  const [editing, setEditing] = useState(false);
  const [state, action, pending] = useActionState<FormState, FormData>(
    async (previous, data) => {
      const reply = await updateDestination(id, previous, data);
      if (reply.ok) setEditing(false);
      return reply;
    },
    {},
  );
  const opener = useRef<HTMLButtonElement>(null);

  function cancel() {
    setEditing(false);
    requestAnimationFrame(() => opener.current?.focus());
  }

  if (!editing) {
    return (
      <div>
        <div className="flex items-start gap-2">
          <p className="min-w-0 py-2.5 text-muted-foreground">
            Leads to{" "}
            <a
              href={destination}
              rel="noreferrer noopener"
              target="_blank"
              className="break-all text-foreground underline underline-offset-4"
            >
              {destination}
            </a>
          </p>
          <Button
            ref={opener}
            variant="ghost"
            className="h-11 shrink-0 gap-2 px-3"
            onClick={() => setEditing(true)}
          >
            <Pencil aria-hidden="true" />
            Edit
          </Button>
        </div>
        <p role="status" className="text-muted-foreground">
          {state.ok ? state.message : null}
        </p>
      </div>
    );
  }

  return (
    <form
      action={action}
      noValidate
      onKeyDown={(event) => event.key === "Escape" && cancel()}
      className="max-w-2xl space-y-4 py-2"
    >
      <Field
        key={state.at}
        name="destination"
        label="New address"
        type="url"
        inputMode="url"
        autoComplete="off"
        spellCheck={false}
        autoFocus
        required
        defaultValue={state.errors ? state.values?.destination : destination}
        error={state.errors?.destination}
      />
      {state.message && !state.ok ? (
        <p role="alert" className="text-destructive">
          {state.message}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button type="submit" disabled={pending} className="h-11 px-5">
          {pending ? "Saving…" : "Save address"}
        </Button>
        <Button type="button" variant="ghost" className="h-11 px-4" onClick={cancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
