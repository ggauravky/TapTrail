"use client";

import { ImageIcon, Link2, Plus } from "lucide-react";
import { usePathname } from "next/navigation";
import { startTransition, useActionState, useEffect, useEffectEvent, useRef, useState } from "react";
import { useBrowserCheck } from "@/components/browser-check";
import { AliasField, LinkFields } from "@/components/link-fields";
import { NewImageForm } from "@/components/new-image";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { answer } from "@/lib/answer";
import { createLink, createLinkHere, type MadeLink } from "@/lib/links/actions";
import { cn } from "cn";

/** Opens the page of the new link, or hands over its id when `onMade` is given. */
export function NewLinkForm({ host, onMade }: { host: string; onMade?: (id: string) => void }) {
  const [state, action, pending] = useActionState<MadeLink, FormData>(
    (previous, data) => answer(onMade ? createLinkHere(previous, data) : createLink(previous, data)),
    {},
  );
  const check = useBrowserCheck(pending);
  const [alias, setAlias] = useState("");
  // The same for every try from this form, so a double submit cannot make two links.
  const [requestKey] = useState(() => crypto.randomUUID());
  const form = useRef<HTMLFormElement>(null);

  // A Turnstile token works once, so every reply needs a new one.
  const answered = useEffectEvent(() => {
    if (state.id) return onMade?.(state.id);
    check.reset();
    form.current?.querySelector<HTMLInputElement>("[aria-invalid=true]")?.focus();
  });
  useEffect(() => {
    if (state.at) answered();
  }, [state.at]);

  return (
    <form ref={form} action={action} onSubmit={check.used} noValidate className="space-y-5">
      <input type="hidden" name="requestKey" value={requestKey} />
      <LinkFields errors={state.errors} confirmHost={state.confirmHost} threat={state.threat}>
        <AliasField host={host} value={alias} onChange={setAlias} error={state.errors?.alias} />
      </LinkFields>
      {check.widget}
      {state.message ? (
        <p role="alert" className="text-destructive">
          {state.message}
        </p>
      ) : null}
      <Button type="submit" size="lg" disabled={pending || check.waiting} className="w-full">
        {pending ? "Shortening…" : check.waiting ? "Checking your browser…" : "Shorten link"}
      </Button>
    </form>
  );
}

const kinds = [
  { id: "address", label: "Address", Icon: Link2 },
  { id: "image", label: "Image", Icon: ImageIcon },
] as const;

/** An address or a picture. Both forms stay, so switching loses nothing that was typed. */
function NewLinkForms({ host }: { host: string }) {
  const [kind, setKind] = useState<(typeof kinds)[number]["id"]>("address");
  const [imageSeen, setImageSeen] = useState(false);
  return (
    <>
      <fieldset className="mb-5 grid grid-cols-2 gap-1 rounded-full bg-muted p-1">
        <legend className="sr-only">What the link opens</legend>
        {kinds.map(({ id, label, Icon }) => (
          <label
            key={id}
            className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full font-semibold text-muted-foreground transition-colors duration-150 has-checked:bg-card has-checked:text-foreground has-checked:shadow-card has-focus-visible:ring-3 has-focus-visible:ring-ring/60"
          >
            <input
              type="radio"
              name="kind"
              checked={kind === id}
              onChange={() => {
                setKind(id);
                if (id === "image") setImageSeen(true);
              }}
              className="sr-only"
            />
            <Icon aria-hidden="true" className="size-4" />
            <span>{label}</span>
          </label>
        ))}
      </fieldset>
      <div hidden={kind !== "address"}>
        <NewLinkForm host={host} />
      </div>
      {imageSeen ? (
        <div hidden={kind !== "image"}>
          <NewImageForm host={host} />
        </div>
      ) : null}
    </>
  );
}

const place = "pr-4 pl-3 max-[23rem]:px-3.5";

const Label = ({ children }: { children?: string }) => (
  <>
    <Plus aria-hidden="true" />
    {children ?? (
      // "New link", then "New", then only the plus as the screen narrows.
      <span className="max-[23rem]:sr-only">
        New<span className="max-sm:sr-only"> link</span>
      </span>
    )}
  </>
);

/** The button before the page knows its own address, so the header does not move when it does. */
export const NewLinkPlaceholder = ({ className }: { className?: string }) => (
  <span aria-hidden="true" className={buttonVariants({ className: cn(place, className) })}>
    <Label />
  </span>
);

/** Creating a link opens its page, and a new page closes the dialog. */
export function NewLinkButton({
  host,
  images,
  label,
  className,
}: {
  host: string;
  /** False when no image service is set up. */
  images: boolean;
  label?: string;
  className?: string;
}) {
  const path = usePathname();
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  return (
    <Dialog open={openedOn === path} onOpenChange={(open) => (open ? startTransition(() => setOpenedOn(path)) : setOpenedOn(null))}>
      <DialogTrigger render={<Button className={cn(place, className)} />}>
        <Label>{label}</Label>
      </DialogTrigger>
      <DialogContent title={images ? "New link" : "Shorten a link"}>
        {images ? <NewLinkForms host={host} /> : <NewLinkForm host={host} />}
      </DialogContent>
    </Dialog>
  );
}
