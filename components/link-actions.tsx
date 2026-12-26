"use client";

import { Check, Copy, Download, MoreHorizontal, Pencil, Power, QrCode, Share2 } from "lucide-react";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { LinkFields } from "@/components/link-fields";
import { TaggedCopy } from "@/components/tagged-copy";
import { toast } from "@/components/toaster";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/ui/menu";
import { useCopy } from "@/components/use-copy";
import { setLinkActive, updateLink, type FormState } from "@/lib/links/actions";
import type { LinkState } from "@/lib/links/state";

export type LinkItem = {
  id: string;
  code: string;
  url: string;
  destination: string;
  state: LinkState;
  expiresAt: string | null;
  clickLimit: number | null;
  locked: boolean;
  tags: string[];
  clicks: number;
  created: string;
};

const withoutScheme = (url: string) => url.replace(/^https?:\/\//, "");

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
        <div className="mt-5 grid grid-cols-2 gap-2">
          {[
            ["png", "PNG for screens"],
            ["svg", "SVG for print"],
          ].map(([type, label]) => (
            <a
              key={type}
              href={`${qr}?format=${type}&download`}
              download
              className={buttonVariants({ variant: "outline" })}
            >
              <Download aria-hidden="true" />
              {label}
            </a>
          ))}
        </div>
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

type Open = "qr" | "edit" | "tagged" | null;

function LinkDialogs({ link, open, setOpen }: { link: LinkItem; open: Open; setOpen: (open: Open) => void }) {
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
        variant="ghost"
        size="icon"
        className="hidden sm:inline-flex"
        title="QR code"
        aria-label={`QR code for ${link.code}`}
        onClick={() => setOpen("qr")}
      >
        <QrCode aria-hidden="true" />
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
          <MenuItem className="sm:hidden" onClick={() => setOpen("qr")}>
            <QrCode aria-hidden="true" />
            QR code
          </MenuItem>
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
      <LinkDialogs link={link} open={open} setOpen={setOpen} />
    </div>
  );
}
