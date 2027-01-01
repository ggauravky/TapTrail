"use client";

import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import { ChevronDown } from "lucide-react";
import { useTheme } from "next-themes";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { answer } from "@/lib/answer";
import { sendReport, type ReportState } from "@/lib/reports/actions";
import { DETAILS_MAX, reasonNames } from "@/lib/reports/reasons";

/** How long to wait for the browser check before letting people go on without it. */
const CHECK_TIMEOUT_MS = 6000;
const control =
  "w-full rounded-lg border border-input bg-background px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/60 aria-invalid:border-destructive";

export function ReportForm({ host, link }: { host: string; link: string }) {
  const [state, action, pending] = useActionState<ReportState, FormData>(
    (previous, data) => answer(sendReport(previous, data)),
    {},
  );
  const [check, setCheck] = useState<"waiting" | "done" | "blocked">("waiting");
  // Controlled, because React empties a form after every reply.
  const [values, setValues] = useState({ link, reason: "", details: "" });
  const turnstile = useRef<TurnstileInstance>(null);
  const form = useRef<HTMLFormElement>(null);
  const done = useRef<HTMLHeadingElement>(null);
  const { resolvedTheme } = useTheme();
  const id = useId();

  useEffect(() => {
    if (!state.at) return;
    if (state.ok) return done.current?.focus();
    turnstile.current?.reset();
    form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [state.at, state.ok]);

  useEffect(() => {
    if (check !== "waiting" || pending) return;
    const timer = setTimeout(() => setCheck("done"), CHECK_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [check, pending]);

  if (state.ok) {
    return (
      <div className="py-4">
        <h2 ref={done} tabIndex={-1} className="text-xl font-semibold outline-none">
          Report sent
        </h2>
        <p className="mt-1 text-muted-foreground">
          Thank you. TapTrail will look at it and disable it if it breaks the rules.
        </p>
      </div>
    );
  }

  return (
    <form
      ref={form}
      action={action}
      onSubmit={() => setCheck((now) => (now === "blocked" ? now : "waiting"))}
      noValidate
      className="space-y-5"
    >
      <Field
        name="link"
        label="Short link or page"
        placeholder={`${host}/example`}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={300}
        value={values.link}
        onChange={(event) => setValues({ ...values, link: event.target.value })}
        error={state.errors?.link}
      />
      <div className="space-y-2">
        <Label htmlFor={`${id}-reason`} className="text-base font-semibold">
          What is wrong with it?
        </Label>
        <div className="relative">
          <select
            id={`${id}-reason`}
            name="reason"
            value={values.reason}
            onChange={(event) => setValues({ ...values, reason: event.target.value })}
            aria-invalid={state.errors?.reason ? true : undefined}
            aria-describedby={state.errors?.reason ? `${id}-reason-error` : undefined}
            className={`${control} h-12 cursor-pointer appearance-none pr-10`}
          >
            <option value="">Choose a reason</option>
            {Object.entries(reasonNames).map(([value, name]) => (
              <option key={value} value={value}>
                {name}
              </option>
            ))}
          </select>
          <ChevronDown aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" />
        </div>
        {state.errors?.reason ? (
          <p id={`${id}-reason-error`} className="text-destructive">{state.errors.reason}</p>
        ) : null}
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${id}-details`} className="text-base font-semibold">
          Details (optional)
        </Label>
        <textarea
          id={`${id}-details`}
          name="details"
          rows={4}
          maxLength={DETAILS_MAX}
          value={values.details}
          onChange={(event) => setValues({ ...values, details: event.target.value })}
          aria-invalid={state.errors?.details ? true : undefined}
          aria-describedby={`${id}-details-hint`}
          className={`${control} py-2.5`}
        />
        <p id={`${id}-details-hint`} className={state.errors?.details ? "text-destructive" : "text-sm text-muted-foreground"}>
          {state.errors?.details ?? "Please leave out personal information."}
        </p>
      </div>
      <Turnstile
        ref={turnstile}
        siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? ""}
        options={{
          action: "report-link",
          size: "flexible",
          appearance: "interaction-only",
          theme: resolvedTheme === "dark" ? "dark" : "light",
        }}
        className={check === "blocked" ? "hidden" : undefined}
        onSuccess={() => setCheck("done")}
        onError={() => setCheck("blocked")}
      />
      {state.message ? (
        <p role="alert" className="text-destructive">{state.message}</p>
      ) : null}
      <Button type="submit" size="lg" disabled={pending || check === "waiting"} className="w-full">
        {pending ? "Sending…" : check === "waiting" ? "Checking your browser…" : "Send report"}
      </Button>
    </form>
  );
}
