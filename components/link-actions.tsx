"use client";

import { Check, Copy, Download, MoreHorizontal, Palette, Pencil, Power, QrCode, Share2, Trash2 } from "lucide-react";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { LinkFields } from "@/components/link-fields";
import { TaggedCopy } from "@/components/tagged-copy";
import { toast } from "@/components/toaster";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/ui/menu";
import { useCopy } from "@/components/use-copy";
import { deleteAndLeave, deleteLinks, setLinkActive, updateLink, type FormState } from "@/lib/links/actions";
import { codeNotes, type LinkState } from "@/lib/links/state";
import { cn } from "cn";

export type LinkItem = {
  id: string;
  code: string;
  url: string;
  destination: string;
  /** Set when the link shows a picture on TapTrail instead of leading away. */
  image: { id: string; title: string | null } | null;
  state: LinkState;
  expiresAt: string | null;
  clickLimit: number | null;
  locked: boolean;
  tags: string[];
  clicks: number;
  created: string;
};

const withoutScheme = (url: string) => url.replace(/^https?:\/\//, "");

/** Where a link leads, in words its owner knows. */
export const leadsTo = ({ destination, image }: Pick<LinkItem, "destination" | "image">) =>
  image ? (image.title ? `Image: ${image.title}` : "Image") : withoutScheme(destination);

function useToggle({ id, state }: LinkItem) {
  const [pending, start] = useTransition();
  const toggle = () =>
    start(async () => {
      const reply = await setLinkActive(id, state === "off");
      if (reply.message) toast(reply.message, reply.ok ? "done" : "error");
    });
  return [pending, toggle] as const;
}

function QrDialog({ link, ...dialog }: { link: LinkItem; open: boolean; onOpenChange: (open: boolean) => void }) {
  const qr = `/api/links/${link.id}/qr`;
  return (
    <Dialog {...dialog}>
      <DialogContent title="QR code" description={withoutScheme(link.url)}>
        {/* eslint-disable-next-line @next/next/no-img-element -- private, per-user SVG */}
        <img
          src={qr}
          alt={`QR code that opens ${link.url}`}
          width={256}
          height={256}
          className="mx-auto size-64 rounded-xl border bg-white"
        />
        {codeNotes[link.state] ? <p className="mt-4 text-center text-muted-foreground">{codeNotes[link.state]}</p> : null}
        <div className="mt-5 grid grid-cols-2 gap-2">
          <Link
            href={`/dashboard/links/${link.id}/qr`}
            className={cn(buttonVariants({ size: "lg" }), "col-span-2")}
          >
            <Palette aria-hidden="true" />
            Customise
          </Link>
          {[
            ["png", "Download PNG"],
            ["svg", "Download SVG"],
          ].map(([type, label]) => (
            <a
              key={type}
              href={`${qr}?format=${type}&download`}
              download
              className={cn(buttonVariants({ variant: "outline", size: "lg" }), "px-2")}
            >
              <Download aria-hidden="true" />
              {label}
            </a>
          ))}
        </div>
        <p className="mt-3 text-center text-sm text-muted-foreground">
          Customise adds colours, a logo, print PDFs, posters and more.
        </p>
      </DialogContent>
    </Dialog>
  );
}

function EditForm({ link, onDone }: { link: LinkItem; onDone: () => void }) {
  const [state, action, pending] = useActionState<FormState, FormData>(async (previous, data) => {
    const reply = await updateLink(link.id, previous, data);
    if (reply.ok) {
      toast(reply.message ?? "Changes saved.");
      onDone();
    }
    return reply;
  }, {});
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.at) form.current?.querySelector<HTMLInputElement>("[aria-invalid=true]")?.focus();
  }, [state.at]);

  return (
    <form ref={form} action={action} noValidate className="space-y-5">
      <LinkFields link={link} errors={state.errors} confirmHost={state.confirmHost} threat={state.threat} />
      {state.message && !state.ok ? (
        <p role="alert" className="text-destructive">
          {state.message}
        </p>
      ) : null}
      <Button type="submit" size="lg" disabled={pending} className="w-full">
        {pending ? "Saving…" : "Save changes"}
      </Button>
    </form>
  );
}

/** Asks first, and says what a deletion means. `run` answers with the message to show. */
export function DeleteDialog({
  title,
  about,
  many = false,
  run,
  open,
  onOpenChange,
}: {
  title: string;
  about?: string;
  many?: boolean;
  run: () => Promise<FormState>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [pending, start] = useTransition();
  const remove = () =>
    start(async () => {
      let reply: FormState;
      try {
        reply = await run();
      } catch (error) {
        try {
          unstable_rethrow(error);
        } catch (redirect) {
          // The link was deleted from its own page, and the list opens now.
          toast("Link deleted.");
          throw redirect;
        }
        reply = { message: "TapTrail did not answer. Try again." };
      }
      if (reply.message) toast(reply.message, reply.ok ? "done" : "error");
      if (reply.ok) onOpenChange(false);
    });
  return (
    <Dialog open={open} onOpenChange={(next) => (pending ? undefined : onOpenChange(next))}>
      <DialogContent title={title} description={about}>
        <ul className="list-disc space-y-1.5 pl-5 text-pretty marker:text-muted-foreground">
          <li>Visitors can no longer open {many ? "them" : "it"}, also through a printed QR code.</li>
          <li>{many ? "They disappear" : "It disappears"} from your links, totals and exports.</li>
          <li>Nobody can use {many ? "their names" : "its name"} again, not even you.</li>
        </ul>
        <p className="mt-4 text-pretty text-muted-foreground">
          You cannot undo this. To pause {many ? "them" : "it"} instead, choose “Turn off”. TapTrail keeps a record of deleted links.
        </p>
        <div className="mt-6 grid grid-cols-2 gap-2">
          <Button variant="outline" size="lg" disabled={pending} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="destructive" size="lg" disabled={pending} onClick={remove}>
            {pending ? "Deleting…" : "Delete"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

type Open = "qr" | "edit" | "tagged" | "delete" | null;

/** `leave` is for the page of the link, which is gone after a deletion. */
function LinkDialogs({ link, open, setOpen, leave }: { link: LinkItem; open: Open; setOpen: (open: Open) => void; leave?: boolean }) {
  const close = (next: boolean) => !next && setOpen(null);
  return (
    <>
      <QrDialog link={link} open={open === "qr"} onOpenChange={close} />
      <Dialog open={open === "tagged"} onOpenChange={close}>
        <DialogContent
          title="Tagged copy"
          description="It leads to the same place, and its clicks are counted apart from the others."
        >
          <TaggedCopy url={link.url} />
        </DialogContent>
      </Dialog>
      <Dialog open={open === "edit"} onOpenChange={close}>
        <DialogContent title="Edit link" description={withoutScheme(link.url)}>
          <EditForm link={link} onDone={() => setOpen(null)} />
        </DialogContent>
      </Dialog>
      <DeleteDialog
        title="Delete this link?"
        about={withoutScheme(link.url)}
        run={() => (leave ? deleteAndLeave(link.id) : deleteLinks([link.id]))}
        open={open === "delete"}
        onOpenChange={close}
      />
    </>
  );
}

/** Copy, QR and a menu, for one row of the list. */
export function RowActions({ link }: { link: LinkItem }) {
  const [copied, copy] = useCopy(link.url);
  const [pending, toggle] = useToggle(link);
  const [open, setOpen] = useState<Open>(null);

  return (
    <div className="flex shrink-0 items-center">
      <Button variant="ghost" size="icon" title="Copy link" aria-label={`Copy ${link.code}`} onClick={copy}>
        {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
      </Button>
      <Button
        variant="outline"
        className="mx-1 px-2.5"
        title="QR code"
        aria-label={`QR code for ${link.code}`}
        onClick={() => setOpen("qr")}
      >
        <QrCode aria-hidden="true" />
        <span className="max-sm:hidden">QR</span>
      </Button>
      <Menu>
        <MenuTrigger
          render={<Button variant="ghost" size="icon" disabled={pending} />}
          title="More"
          aria-label={`More for ${link.code}`}
        >
          <MoreHorizontal aria-hidden="true" />
        </MenuTrigger>
        <MenuContent>
          <MenuItem onClick={() => setOpen("tagged")}>
            <Share2 aria-hidden="true" />
            Tagged copy
          </MenuItem>
          {link.state === "blocked" ? null : (
            <>
              <MenuItem onClick={() => setOpen("edit")}>
                <Pencil aria-hidden="true" />
                Edit
              </MenuItem>
              <MenuItem onClick={toggle}>
                <Power aria-hidden="true" />
                {link.state === "off" ? "Turn on" : "Turn off"}
              </MenuItem>
            </>
          )}
          <MenuItem className="text-destructive" onClick={() => setOpen("delete")}>
            <Trash2 aria-hidden="true" />
            Delete
          </MenuItem>
        </MenuContent>
      </Menu>
      <LinkDialogs link={link} open={open} setOpen={setOpen} />
    </div>
  );
}

/** The same actions as full buttons, for the link's own page. */
export function LinkToolbar({ link }: { link: LinkItem }) {
  const [copied, copy] = useCopy(link.url);
  const [pending, toggle] = useToggle(link);
  const [open, setOpen] = useState<Open>(null);

  return (
    <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
      <Button onClick={copy} className="max-sm:col-span-2 sm:min-w-32">
        {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
        {copied ? "Copied" : "Copy link"}
      </Button>
      <Button variant="outline" onClick={() => setOpen("tagged")}>
        <Share2 aria-hidden="true" />
        Tagged copy
      </Button>
      <Button variant="outline" onClick={() => setOpen("qr")}>
        <QrCode aria-hidden="true" />
        QR code
      </Button>
      {link.state === "blocked" ? null : (
        <>
          <Button variant="outline" onClick={() => setOpen("edit")}>
            <Pencil aria-hidden="true" />
            Edit
          </Button>
          <Button variant="outline" disabled={pending} onClick={toggle}>
            <Power aria-hidden="true" />
            {pending ? "Saving…" : link.state === "off" ? "Turn on" : "Turn off"}
          </Button>
        </>
      )}
      <Button variant="destructive" onClick={() => setOpen("delete")}>
        <Trash2 aria-hidden="true" />
        Delete
      </Button>
      <LinkDialogs link={link} open={open} setOpen={setOpen} leave />
    </div>
  );
}
