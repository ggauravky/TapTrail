"use client";

import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import { Plus } from "lucide-react";
import { useTheme } from "next-themes";
import { usePathname } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { Field } from "@/components/field";
import { LinkFields } from "@/components/link-fields";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { createLink, type FormState } from "@/lib/links/actions";
import { cn } from "cn";

/** How long to wait for the browser check before letting people go on without it. */
const CHECK_TIMEOUT_MS = 6000;

function NewLinkForm({ host }: { host: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(createLink, {});
  const [check, setCheck] = useState<"waiting" | "done" | "blocked">("waiting");
  const [alias, setAlias] = useState("");
  // The same for every try from this form, so a double submit cannot make two links.
  const [requestKey] = useState(() => crypto.randomUUID());
  const turnstile = useRef<TurnstileInstance>(null);
  const form = useRef<HTMLFormElement>(null);
  const { resolvedTheme } = useTheme();

  // A Turnstile token works once, so every reply needs a new one.
  useEffect(() => {
    if (!state.at) return;
    turnstile.current?.reset();
    form.current?.querySelector<HTMLInputElement>("[aria-invalid=true]")?.focus();
  }, [state.at]);

  // Ad blockers can stop the check without any error, so it never holds up the
  // form for long. The server allows fewer links without it.
  useEffect(() => {
    if (check !== "waiting" || pending) return;
    const timer = setTimeout(() => setCheck("done"), CHECK_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [check, pending]);

  return (
    <form
      ref={form}
      action={action}
      onSubmit={() => setCheck((now) => (now === "blocked" ? now : "waiting"))}
      noValidate
      className="space-y-5"
    >
      <input type="hidden" name="requestKey" value={requestKey} />
      <LinkFields errors={state.errors} confirmHost={state.confirmHost} threat={state.threat}>
        <Field
          name="alias"
          label="Short name (optional)"
          prefix={`${host}/`}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={50}
          value={alias}
          onChange={(event) => setAlias(event.target.value)}
          error={state.errors?.alias}
          hint="Leave it empty for a random 7-character code. A name cannot be changed later."
        />
      </LinkFields>
      <Turnstile
        ref={turnstile}
        siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? ""}
        options={{
          action: "create-link",
          size: "flexible",
          appearance: "interaction-only",
          theme: resolvedTheme === "dark" ? "dark" : "light",
        }}
        className={check === "blocked" ? "hidden" : undefined}
        onSuccess={() => setCheck("done")}
        onError={() => setCheck("blocked")}
      />
      {state.message ? (
        <p role="alert" className="text-destructive">
          {state.message}
        </p>
      ) : null}
      <Button type="submit" size="lg" disabled={pending || check === "waiting"} className="w-full">
        {pending ? "Shortening…" : check === "waiting" ? "Checking your browser…" : "Shorten link"}
      </Button>
    </form>
  );
}

/** Creating a link opens its page, and a new page closes the dialog. */
export function NewLinkButton({
  host,
  label,
  className,
}: {
  host: string;
  label?: string;
  className?: string;
}) {
  const path = usePathname();
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  return (
    <Dialog open={openedOn === path} onOpenChange={(open) => setOpenedOn(open ? path : null)}>
      <DialogTrigger render={<Button className={cn("pr-4 pl-3 max-[23rem]:px-3.5", className)} />}>
        <Plus aria-hidden="true" />
        {label ?? (
          // "New link", then "New", then only the plus as the screen narrows.
          <span className="max-[23rem]:sr-only">
            New<span className="max-sm:sr-only"> link</span>
          </span>
        )}
      </DialogTrigger>
      <DialogContent title="Shorten a link">
        <NewLinkForm host={host} />
      </DialogContent>
    </Dialog>
  );
}
