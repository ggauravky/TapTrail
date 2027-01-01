"use client";

import { Check, Copy, Download, MoreHorizontal, Palette, Pencil, Power, QrCode, Share2, Trash2 } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useId, useOptimistic, useRef, useState, useTransition } from "react";
import { LinkFields } from "@/components/link-fields";
import { TaggedCopy } from "@/components/tagged-copy";
import { toast } from "@/components/toaster";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/ui/menu";
import { useCopy } from "@/components/use-copy";
import { answer } from "@/lib/answer";
import { deleteAndLeave, setLinkActive, updateLink, type FormState } from "@/lib/links/actions";
import { deletePhrase, isDeletePhrase } from "@/lib/links/list";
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
  /** It opens, but the page behind it failed on three days, see lib/checks. */
  broken: boolean;
  expiresAt: string | null;
  clickLimit: number | null;
  locked: boolean;
  tags: string[];
  campaign: { id: string; name: string } | null;
  clicks: number;
  created: string;
};

const withoutScheme = (url: string) => url.replace(/^https?:\/\//, "");

/** Where a link leads, in words its owner knows. */
export const leadsTo = ({ destination, image }: Pick<LinkItem, "destination" | "image">) =>
  image ? (image.title ? `Image: ${image.title}` : "Image") : withoutScheme(destination);

/** What a link does after its switch is used. Shown at once; the server answers with the real state. */
export function stateAfter(link: LinkItem, on: boolean): LinkState {
  if (link.state === "blocked") return "blocked";
  if (!on) return "off";
  if (link.expiresAt && Date.parse(link.expiresAt) <= Date.now()) return "expired";
  return link.clickLimit !== null && link.clicks >= link.clickLimit ? "full" : "on";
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
    const reply: FormState = await answer(updateLink(link.id, previous, data));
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
  confirm,
  run,
  open,
  onOpenChange,
}: {
  title: string;
  about?: string;
  many?: boolean;
  /** How many links go at once, when that number has to be typed first. */
  confirm?: number;
  /** Without a promise, the caller shows the result itself and the window closes at once. */
  run: (typed: string) => Promise<FormState> | void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [pending, start] = useTransition();
  const [typed, setTyped] = useState("");
  const field = useId();
  const ready = confirm === undefined || isDeletePhrase(typed, confirm);
  const move = (next: boolean) => {
    if (!next) setTyped("");
    onOpenChange(next);
  };
  const remove = () => {
    const work = run(typed);
    if (!work) return move(false);
    start(async () => {
      let reply: FormState;
      try {
        reply = await answer(work);
      } catch (redirect) {
        // The link was deleted from its own page, and the list opens now.
        toast("Link deleted.");
        throw redirect;
      }
      if (reply.message) toast(reply.message, reply.ok ? "done" : "error");
      if (reply.ok) move(false);
    });
  };
  return (
    <Dialog open={open} onOpenChange={(next) => (pending ? undefined : move(next))}>
      <DialogContent title={title} description={about}>
        <ul className="list-disc space-y-1.5 pl-5 text-pretty marker:text-muted-foreground">
          <li>Visitors can no longer open {many ? "them" : "it"}, also through a printed QR code.</li>
          <li>{many ? "They disappear" : "It disappears"} from your links, totals and exports.</li>
          <li>Nobody can use {many ? "their names" : "its name"} again, not even you.</li>
        </ul>
        <p className="mt-4 text-pretty text-muted-foreground">
          You cannot undo this. To pause {many ? "them" : "it"} instead, choose “Turn off”. TapTrail keeps a record of deleted links.
        </p>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (ready && !pending) remove();
          }}
        >
          {confirm === undefined ? null : (
            <div className="mt-4">
              <label htmlFor={field} className="font-semibold">
                Type “{deletePhrase(confirm)}” to confirm
              </label>
              <Input
                id={field}
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                className="mt-2 h-12 text-base md:text-base"
              />
            </div>
          )}
          <div className="mt-6 grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" size="lg" disabled={pending} onClick={() => move(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive" size="lg" disabled={pending || !ready}>
              {pending ? "Deleting…" : "Delete"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type Open = "qr" | "edit" | "tagged" | "delete" | null;

function LinkDialogs({ link, open, setOpen, remove }: { link: LinkItem; open: Open; setOpen: (open: Open) => void; remove: () => Promise<FormState> | void }) {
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
        run={remove}
        open={open === "delete"}
        onOpenChange={close}
      />
    </>
  );
}

/** Copy, QR and a menu, for one row of the list. */
export function RowActions({ link, canEdit, onToggle, onDelete }: { link: LinkItem; canEdit: boolean; onToggle: () => void; onDelete: () => void }) {
  const [copied, copy] = useCopy(link.url);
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
          render={<Button variant="ghost" size="icon" />}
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
          {link.state === "blocked" || !canEdit ? null : (
            <>
              <MenuItem onClick={() => setOpen("edit")}>
                <Pencil aria-hidden="true" />
                Edit
              </MenuItem>
              <MenuItem onClick={onToggle}>
                <Power aria-hidden="true" />
                {link.state === "off" ? "Turn on" : "Turn off"}
              </MenuItem>
            </>
          )}
          {canEdit ? (
            <MenuItem className="text-destructive" onClick={() => setOpen("delete")}>
              <Trash2 aria-hidden="true" />
              Delete
            </MenuItem>
          ) : null}
        </MenuContent>
      </Menu>
      <LinkDialogs link={link} open={open} setOpen={setOpen} remove={onDelete} />
    </div>
  );
}

/** The same actions as full buttons, for the link's own page. */
export function LinkToolbar({ link, canEdit }: { link: LinkItem; canEdit: boolean }) {
  const [copied, copy] = useCopy(link.url);
  const [state, setState] = useOptimistic(link.state);
  const [, start] = useTransition();
  const toggle = () =>
    start(async () => {
      const on = state === "off";
      setState(stateAfter(link, on));
      const reply = await answer(setLinkActive(link.id, on));
      if (reply.message) toast(reply.message, reply.ok ? "done" : "error");
    });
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
      {link.state === "blocked" || !canEdit ? null : (
        <>
          <Button variant="outline" onClick={() => setOpen("edit")}>
            <Pencil aria-hidden="true" />
            Edit
          </Button>
          <Button variant="outline" onClick={toggle}>
            <Power aria-hidden="true" />
            {state === "off" ? "Turn on" : "Turn off"}
          </Button>
        </>
      )}
      {canEdit ? (
        <Button variant="danger" onClick={() => setOpen("delete")}>
          <Trash2 aria-hidden="true" />
          Delete
        </Button>
      ) : null}
      <LinkDialogs link={link} open={open} setOpen={setOpen} remove={() => deleteAndLeave(link.id)} />
    </div>
  );
}
