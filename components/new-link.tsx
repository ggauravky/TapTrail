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
import { shownSpace } from "@/lib/teams/shown";
import { cn } from "cn";

/** A form that is filled in already, with what was wrong with it. */
type Start = { address: string; alias: string; requestKey: string; state: MadeLink };

/** Opens the page of the new link, or hands over its id and short address when `onMade` is given. */
export function NewLinkForm({ host, campaign, start, onMade }: { host: string; campaign?: string; start?: Start; onMade?: (id: string, short: string) => void }) {
  const [state, action, pending] = useActionState<MadeLink, FormData>((previous, data) => {
    data.set("space", shownSpace());
    return answer(onMade ? createLinkHere(previous, data) : createLink(previous, data));
  }, start?.state ?? {});
  const check = useBrowserCheck(pending);
  const [alias, setAlias] = useState(start?.alias ?? "");
  // The same for every try from this form, so a double submit cannot make two links.
  const [requestKey] = useState(() => start?.requestKey ?? crypto.randomUUID());
  const form = useRef<HTMLFormElement>(null);

  // A Turnstile token works once, so every reply needs a new one.
  const answered = useEffectEvent(() => {
    if (state.id) return onMade?.(state.id, state.short ?? "");
    check.reset();
    form.current?.querySelector<HTMLInputElement>("[aria-invalid=true]")?.focus();
  });
  useEffect(() => {
    if (state.at) answered();
  }, [state.at]);

  return (
    <form ref={form} action={action} onSubmit={check.used} noValidate className="space-y-5">
      <input type="hidden" name="requestKey" value={requestKey} />
      <LinkFields start={start?.address} errors={state.errors} confirmHost={state.confirmHost} threat={state.threat} campaign={campaign}>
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
function NewLinkForms({ host, campaign }: { host: string; campaign?: string }) {
  const [kind, setKind] = useState<(typeof kinds)[number]["id"]>("address");
  const [imageSeen, setImageSeen] = useState(false);
  return (
    <>
      <fieldset className="mb-5 grid grid-cols-2 gap-1 rounded-full bg-muted p-1">
        <legend className="sr-only">What the link opens</legend>
        {kinds.map(({ id, label, Icon }) => (
          <label
            key={id}
            className="relative flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full font-semibold text-muted-foreground transition-colors duration-150 has-checked:bg-card has-checked:text-foreground has-checked:shadow-card has-focus-visible:ring-3 has-focus-visible:ring-ring/60"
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
        <NewLinkForm host={host} campaign={campaign} />
      </div>
      {imageSeen ? (
        <div hidden={kind !== "image"}>
          <NewImageForm host={host} campaign={campaign} />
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
  campaign,
  className,
}: {
  host: string;
  /** False when no image service is set up. */
  images: boolean;
  label?: string;
  /** The campaign that is chosen in the form at the start. */
  campaign?: string;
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
        {images ? <NewLinkForms host={host} campaign={campaign} /> : <NewLinkForm host={host} campaign={campaign} />}
      </DialogContent>
    </Dialog>
  );
}
