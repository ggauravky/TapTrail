"use client";

import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import { useTheme } from "next-themes";
import { useActionState, useEffect, useRef, useState } from "react";
import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import { createLink, type FormState } from "@/lib/links/actions";

export function NewLinkForm({ host, siteKey }: { host: string; siteKey: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(createLink, {});
  const [check, setCheck] = useState<"waiting" | "ready" | "failed">("waiting");
  const turnstile = useRef<TurnstileInstance>(null);
  const form = useRef<HTMLFormElement>(null);
  const { resolvedTheme } = useTheme();

  // A Turnstile token works once, so every reply needs a new one.
  useEffect(() => {
    if (!state.at) return;
    turnstile.current?.reset();
    form.current?.querySelector<HTMLInputElement>("[aria-invalid=true]")?.focus();
  }, [state.at]);

  return (
    <form
      ref={form}
      action={action}
      onSubmit={() => setCheck("waiting")}
      noValidate
      className="max-w-2xl space-y-6"
    >
      <Field
        key={`destination-${state.at}`}
        name="destination"
        label="Address to shorten"
        type="url"
        inputMode="url"
        autoComplete="off"
        spellCheck={false}
        required
        placeholder="https://"
        defaultValue={state.values?.destination}
        error={state.errors?.destination}
      />
      <Field
        key={`alias-${state.at}`}
        name="alias"
        label="Short name (optional)"
        prefix={`${host}/`}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={50}
        defaultValue={state.values?.alias}
        error={state.errors?.alias}
        hint="Leave it empty for a random 7-character code. A name cannot be changed later."
      />
      <div>
        <Turnstile
          ref={turnstile}
          siteKey={siteKey}
          options={{
            action: "create-link",
            size: "flexible",
            theme: resolvedTheme === "dark" ? "dark" : "light",
          }}
          className="min-h-16 max-w-sm"
          onSuccess={() => setCheck("ready")}
          onExpire={() => setCheck("waiting")}
          onError={() => setCheck("failed")}
        />
        {check === "failed" ? (
          <p role="alert" className="mt-2 text-destructive">
            The security check could not load. Turn off content blockers for this page, then reload.
          </p>
        ) : null}
      </div>
      {state.message ? (
        <p role="alert" className="text-destructive">
          {state.message}
        </p>
      ) : null}
      <Button
        type="submit"
        disabled={pending || check !== "ready"}
        className="h-12 w-full px-6 text-base sm:w-auto"
      >
        {pending ? "Shortening…" : check === "waiting" ? "Checking your browser…" : "Shorten link"}
      </Button>
    </form>
  );
}
