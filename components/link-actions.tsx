"use client";

import { Check, Copy, Download, MoreHorizontal, Pencil, Power, QrCode } from "lucide-react";
import { useActionState, useEffect, useState, useTransition } from "react";
import { Field } from "@/components/field";
import { toast } from "@/components/toaster";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/ui/menu";
import { setLinkActive, updateDestination, type FormState } from "@/lib/links/actions";

export type LinkItem = {
  id: string;
  code: string;
  url: string;
  destination: string;
  active: boolean;
  clicks: number;
  created: string;
};

const withoutScheme = (url: string) => url.replace(/^https?:\/\//, "");

function useCopy(url: string) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = () =>
    navigator.clipboard.writeText(url).then(
      () => {
        setCopied(true);
        toast("Link copied");
      },
      () => toast("Copying was blocked. Select the link instead.", "error"),
    );
  return [copied, copy] as const;
}

function useToggle({ id, active }: LinkItem) {
  const [pending, start] = useTransition();
  const toggle = () =>
    start(async () => {
      const reply = await setLinkActive(id, !active);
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
    const reply = await updateDestination(link.id, previous, data);
    if (reply.ok) {
      toast(reply.message ?? "Address saved.");
      onDone();
    }
    return reply;
  }, {});
  return (
    <form action={action} noValidate className="space-y-5">
      <Field
        key={state.at}
        name="destination"
        label="New address"
        type="url"
        inputMode="url"
        autoComplete="off"
        spellCheck={false}
        required
        defaultValue={state.errors ? state.values?.destination : link.destination}
        error={state.errors?.destination}
        hint="The short link and its QR code stay the same."
      />
      {state.message && !state.ok ? (
        <p role="alert" className="text-destructive">
          {state.message}
        </p>
      ) : null}
      <Button type="submit" size="lg" disabled={pending} className="w-full">
        {pending ? "Saving…" : "Save address"}
      </Button>
    </form>
  );
}

function EditDialog({ link, ...dialog }: { link: LinkItem; open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog {...dialog}>
      <DialogContent title="Change where it leads" description={withoutScheme(link.url)}>
        <EditForm link={link} onDone={() => dialog.onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

/** Copy, QR and a menu, for one row of the list. */
export function RowActions({ link }: { link: LinkItem }) {
  const [copied, copy] = useCopy(link.url);
  const [pending, toggle] = useToggle(link);
  const [open, setOpen] = useState<"qr" | "edit" | null>(null);
  const close = (next: boolean) => !next && setOpen(null);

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
          <MenuItem onClick={() => setOpen("edit")}>
            <Pencil aria-hidden="true" />
            Edit address
          </MenuItem>
          <MenuItem onClick={toggle}>
            <Power aria-hidden="true" />
            {link.active ? "Turn off" : "Turn on"}
          </MenuItem>
        </MenuContent>
      </Menu>
      <QrDialog link={link} open={open === "qr"} onOpenChange={close} />
      <EditDialog link={link} open={open === "edit"} onOpenChange={close} />
    </div>
  );
}

/** The same four actions as full buttons, for the link's own page. */
export function LinkToolbar({ link }: { link: LinkItem }) {
  const [copied, copy] = useCopy(link.url);
  const [pending, toggle] = useToggle(link);
  const [open, setOpen] = useState<"qr" | "edit" | null>(null);
  const close = (next: boolean) => !next && setOpen(null);

  return (
    <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
      <Button onClick={copy} className="sm:min-w-32">
        {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
        {copied ? "Copied" : "Copy link"}
      </Button>
      <Button variant="outline" onClick={() => setOpen("qr")}>
        <QrCode aria-hidden="true" />
        QR code
      </Button>
      <Button variant="outline" onClick={() => setOpen("edit")}>
        <Pencil aria-hidden="true" />
        Edit
      </Button>
      <Button variant="outline" disabled={pending} onClick={toggle}>
        <Power aria-hidden="true" />
        {pending ? "Saving…" : link.active ? "Turn off" : "Turn on"}
      </Button>
      <QrDialog link={link} open={open === "qr"} onOpenChange={close} />
      <EditDialog link={link} open={open === "edit"} onOpenChange={close} />
    </div>
  );
}
