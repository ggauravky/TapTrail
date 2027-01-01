"use client";

import { ArrowDown, ArrowUp, Check, Copy, ExternalLink, Eye, EyeOff, GripVertical, Plus, X } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { AddLinkDialog } from "@/components/bio-add-link";
import { RenameDialog } from "@/components/bio-name";
import { PhotoField } from "@/components/bio-photo";
import { Field } from "@/components/field";
import { leadsTo } from "@/components/link-actions";
import { panel } from "@/components/panel";
import { toast } from "@/components/toaster";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCopy } from "@/components/use-copy";
import { answer } from "@/lib/answer";
import { savePage, type SaveReply } from "@/lib/bio/actions";
import { ABOUT_MAX, ITEM_TITLE_MAX, ITEMS_MAX, PAGE_TITLE_MAX } from "@/lib/bio/limits";
import { bioPath } from "@/lib/bio/paths";
import type { Choice, EditorItem, EditorPage } from "@/lib/bio/queries";
import { BIO_STYLE, bioBody } from "@/lib/bio/view";
import { moved } from "@/lib/bio/order";
import type { LinkState } from "@/lib/links/state";
import { cn } from "cn";

const closedNotes: Partial<Record<LinkState, string>> = {
  off: "This link is off, so visitors do not see it.",
  blocked: "TapTrail disabled this link, so visitors do not see it.",
  expired: "This link has expired, so visitors do not see it.",
  full: "This link reached its click limit, so visitors do not see it.",
};

const hostOf = (link: Choice) => (URL.canParse(link.destination) ? new URL(link.destination).hostname.replace(/^www\./, "") : "");
/** Nothing that a password or a limit would keep back. */
const isOpen = (link: Choice) => !link.locked && link.clickLimit === null;
const firstTitle = (link: Choice) =>
  (link.image ? link.image.title || "Picture" : (isOpen(link) && hostOf(link)) || link.code).slice(0, ITEM_TITLE_MAX);

type Draft = { title: string; about: string; showCounts: boolean; items: EditorItem[] };
const print = ({ title, about, showCounts, items }: Draft) =>
  JSON.stringify([title, about, showCounts, items.map((item) => [item.link.id, item.title, item.hidden])]);

function ItemRow({
  item,
  index,
  last,
  dragged,
  invalid,
  onChange,
  onMove,
  onRemove,
  onDrag,
}: {
  item: EditorItem;
  index: number;
  last: number;
  dragged: boolean;
  invalid: boolean;
  onChange: (change: Partial<EditorItem>) => void;
  onMove: (to: number) => void;
  onRemove: () => void;
  onDrag: (event: React.PointerEvent) => void;
}) {
  const { link, title, hidden, clicks } = item;
  const name = title || link.code;
  return (
    <li className={cn("flex gap-1 bg-card py-3 pr-2 sm:pr-3", dragged && "relative z-1 bg-accent")}>
      {/* For mouse and finger. With a keyboard or a screen reader, the arrows beside it do the same. */}
      <span
        aria-hidden="true"
        onPointerDown={onDrag}
        className="grid w-9 shrink-0 cursor-grab touch-none place-items-center text-muted-foreground active:cursor-grabbing sm:w-10"
      >
        <GripVertical className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <Input
          aria-label={`Title for ${link.code}`}
          aria-invalid={invalid || undefined}
          value={title}
          maxLength={ITEM_TITLE_MAX}
          dir="auto"
          onChange={(event) => onChange({ title: event.target.value })}
          className={cn("h-11 bg-background text-base font-semibold md:text-base dark:bg-background", hidden && "opacity-60")}
        />
        <p className="mt-1.5 truncate text-sm text-muted-foreground">
          <span className="font-semibold">{link.code}</span> leads to {leadsTo(link)}
        </p>
        {closedNotes[link.state] ? <p className="text-sm text-destructive">{closedNotes[link.state]}</p> : null}
        {link.locked ? <p className="text-sm text-muted-foreground">Visitors need its password.</p> : null}
        <div className="mt-1 -ml-2 flex flex-wrap items-center">
          {/* Not `disabled`, which would take the focus away at the first and last place. */}
          <Button variant="ghost" size="icon" aria-label={`Move ${name} up`} title="Move up" aria-disabled={index === 0} onClick={() => index > 0 && onMove(index - 1)} className="aria-disabled:opacity-40">
            <ArrowUp aria-hidden="true" />
          </Button>
          <Button variant="ghost" size="icon" aria-label={`Move ${name} down`} title="Move down" aria-disabled={index === last} onClick={() => index < last && onMove(index + 1)} className="aria-disabled:opacity-40">
            <ArrowDown aria-hidden="true" />
          </Button>
          <Button variant="ghost" className="px-3" aria-label={`${hidden ? "Show" : "Hide"} ${name}`} onClick={() => onChange({ hidden: !hidden })}>
            {hidden ? <Eye aria-hidden="true" /> : <EyeOff aria-hidden="true" />}
            {hidden ? "Show" : "Hide"}
          </Button>
          <Button variant="ghost" className="px-3" aria-label={`Remove ${name} from the page`} onClick={onRemove}>
            <X aria-hidden="true" />
            Remove
          </Button>
          <span className="ml-auto pl-2 text-sm text-muted-foreground tabular-nums">
            {clicks.toLocaleString("en")} {clicks === 1 ? "click" : "clicks"} from here
          </span>
        </div>
      </div>
    </li>
  );
}

export function BioEditor({ page, host, url, images }: { page: EditorPage; host: string; url: string; images: boolean }) {
  const [draft, setDraft] = useState<Draft>({ title: page.title, about: page.about, showCounts: page.showCounts, items: page.items });
  const [saved, setSaved] = useState(() => print(draft));
  const [version, setVersion] = useState(page.version);
  const [published, setPublished] = useState(page.published);
  const [photo, setPhoto] = useState(page.photo);
  const [open, setOpen] = useState<"add" | "rename" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const [dragged, setDragged] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const list = useRef<HTMLUListElement>(null);
  const address = `${host}${bioPath(page.name)}`;
  const [copied, copy] = useCopy(url, "Address");

  const change = (part: Partial<Draft>) => setDraft((now) => ({ ...now, ...part }));
  const changeItems = (run: (items: EditorItem[]) => EditorItem[]) => setDraft((now) => ({ ...now, items: run(now.items) }));
  const dirty = print(draft) !== saved;
  const { title, about, showCounts, items } = draft;

  // Closing the tab asks first while something is not saved.
  useEffect(() => {
    if (!dirty) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [dirty]);

  const save = (online: boolean) =>
    start(async () => {
      setProblem(null);
      if (items.some((item) => !item.title.trim())) {
        setProblem("Give every link a title.");
        requestAnimationFrame(() => list.current?.querySelector<HTMLInputElement>("[aria-invalid=true]")?.focus());
        return;
      }
      const sent = print(draft);
      const reply: SaveReply = await answer(
        savePage({ version, title, about, showCounts, published: online, items: items.map((item) => ({ id: item.link.id, title: item.title, hidden: item.hidden })) }),
      );
      if (!reply.ok || !reply.version) return setProblem(reply.message);
      setSaved(sent);
      setVersion(reply.version);
      setPublished(online);
      const slow = reply.message === "Saved." ? null : reply.message;
      toast(slow ?? (online === published ? "Page saved." : online ? "Your page is online." : "Your page is offline."));
    });

  const move = (id: string, to: number) => {
    changeItems((now) => moved(now, now.findIndex((item) => item.link.id === id), to));
    const item = items.find((one) => one.link.id === id);
    setSaid(`${item?.title || item?.link.code} is now at place ${to + 1} of ${items.length}.`);
  };

  const drag = (event: React.PointerEvent, id: string) => {
    if (event.button !== 0) return;
    event.preventDefault();
    setDragged(id);
    const follow = ({ clientY }: PointerEvent) => {
      const middles = [...(list.current?.children ?? [])].map((row) => {
        const { top, height } = row.getBoundingClientRect();
        return top + height / 2;
      });
      changeItems((now) => {
        const from = now.findIndex((item) => item.link.id === id);
        let to = from;
        while (to < now.length - 1 && clientY > middles[to + 1]) to++;
        while (to > 0 && clientY < middles[to - 1]) to--;
        return to === from ? now : moved(now, from, to);
      });
    };
    const stop = () => {
      setDragged(null);
      window.removeEventListener("pointermove", follow);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
    };
    window.addEventListener("pointermove", follow);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  };

  const add = (link: Choice) => {
    if (items.length >= ITEMS_MAX) return toast(`A page holds up to ${ITEMS_MAX} links.`, "error");
    changeItems((now) => (now.some((item) => item.link.id === link.id) ? now : [...now, { link, title: firstTitle(link), hidden: false, clicks: 0 }]));
  };

  const preview = bioBody({
    name: page.name,
    title: title.trim() || null,
    about: about.trim() || null,
    photo: photo && `/api/bio/photo/${photo}`,
    items: items
      .filter((item) => !item.hidden && item.link.state === "on")
      .map(({ link, title: text, clicks }) => ({
        code: link.code,
        title: text,
        host: isOpen(link) && !link.image ? hostOf(link) : null,
        locked: link.locked,
        image: link.image !== null,
        clicks: showCounts ? clicks : null,
      })),
  }, true);

  const look = (
    <section aria-labelledby="preview" className="lg:sticky lg:top-24 lg:self-start">
      <h2 id="preview" className="mb-3 text-xl font-semibold">Preview</h2>
      <style>{BIO_STYLE}</style>
      <div
        inert
        className="bio max-h-[calc(100dvh-11rem)] overflow-y-auto rounded-3xl border shadow-card"
        // The same lines as the real page. bioBody() escapes every text in it.
        dangerouslySetInnerHTML={{ __html: preview }}
      />
    </section>
  );

  if (page.blocked) {
    return (
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div role="alert" className={cn(panel, "h-fit p-5 sm:p-6")}>
          <h2 className="text-xl font-semibold">TapTrail disabled this page</h2>
          <p className="mt-2 text-pretty text-muted-foreground">
            Nobody can open {address}, and you cannot change it. Your short links are not affected by this.
          </p>
        </div>
        {look}
      </div>
    );
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="min-w-0 space-y-6">
        <section aria-labelledby="address" className={cn(panel, "p-4 sm:p-6")}>
          <h2 id="address" className="text-xl font-semibold break-all">{address}</h2>
          <p className="mt-1 text-muted-foreground">
            {published ? "Online. Anyone with the address can open it." : "Offline. Only you can see it here."}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant={published ? "outline" : "default"} disabled={pending} onClick={() => save(!published)}>
              {published ? "Take offline" : dirty ? "Save and publish" : "Publish"}
            </Button>
            <Button variant="outline" onClick={copy}>
              {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
              {copied ? "Copied" : "Copy address"}
            </Button>
            {published ? (
              <a href={bioPath(page.name)} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline" })}>
                <ExternalLink aria-hidden="true" />
                Open page
              </a>
            ) : null}
            <Button variant="ghost" onClick={() => setOpen("rename")}>Change name</Button>
          </div>
        </section>

        <section aria-labelledby="about-you" className={cn(panel, "space-y-5 p-4 sm:p-6")}>
          <h2 id="about-you" className="text-xl font-semibold">About you</h2>
          {images ? <PhotoField photo={photo} onChange={setPhoto} /> : null}
          <Field
            name="title"
            label="Your name (optional)"
            autoComplete="off"
            dir="auto"
            maxLength={PAGE_TITLE_MAX}
            value={title}
            onChange={(event) => change({ title: event.target.value })}
            hint={`Without one, the page shows @${page.name}.`}
          />
          <div className="space-y-2">
            <Label htmlFor="bio-about" className="text-base font-semibold">About you (optional)</Label>
            <textarea
              id="bio-about"
              rows={3}
              dir="auto"
              maxLength={ABOUT_MAX}
              value={about}
              onChange={(event) => change({ about: event.target.value })}
              aria-describedby="bio-about-hint"
              className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/60"
            />
            <p id="bio-about-hint" className="text-sm text-muted-foreground tabular-nums">{about.length} of {ABOUT_MAX} characters</p>
          </div>
        </section>

        <section aria-labelledby="links" className={panel}>
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-6 sm:pt-6">
            <div>
              <h2 id="links" className="text-xl font-semibold">Links</h2>
              <p className="text-sm text-muted-foreground tabular-nums">{items.length} of {ITEMS_MAX}</p>
            </div>
            <Button variant="outline" onClick={() => setOpen("add")} disabled={items.length >= ITEMS_MAX}>
              <Plus aria-hidden="true" />
              Add a link
            </Button>
          </div>
          {items.length === 0 ? (
            <p className="border-t px-4 py-10 text-center text-pretty text-muted-foreground sm:px-6">No links yet. Add one of yours, or a new address.</p>
          ) : (
            <ul ref={list} className="divide-y overflow-hidden rounded-b-xl border-t">
              {items.map((item, index) => (
                <ItemRow
                  key={item.link.id}
                  item={item}
                  index={index}
                  last={items.length - 1}
                  dragged={dragged === item.link.id}
                  invalid={problem !== null && !item.title.trim()}
                  onChange={(part) => changeItems((now) => now.map((one) => (one.link.id === item.link.id ? { ...one, ...part } : one)))}
                  onMove={(to) => move(item.link.id, to)}
                  onRemove={() => {
                    changeItems((now) => now.filter((one) => one.link.id !== item.link.id));
                    setSaid(`${item.title || item.link.code} removed.`);
                  }}
                  onDrag={(event) => drag(event, item.link.id)}
                />
              ))}
            </ul>
          )}
          <p role="status" className="sr-only">{said}</p>
        </section>

        <section aria-labelledby="counts" className={cn(panel, "p-4 sm:p-6")}>
          <h2 id="counts" className="text-xl font-semibold">Click counts</h2>
          <label className="mt-2 flex min-h-11 w-fit cursor-pointer items-center gap-3 font-semibold">
            <input
              type="checkbox"
              checked={showCounts}
              onChange={(event) => change({ showCounts: event.target.checked })}
              className="size-5 shrink-0 accent-trail outline-none focus-visible:ring-3 focus-visible:ring-ring/60"
            />
            Show them to visitors
          </label>
          <p className="text-sm text-pretty text-muted-foreground">
            Visitors then see how often each link was opened from this page, up to ten minutes old. Clicks from other places stay private.
          </p>
        </section>

        <div className={cn("sticky bottom-3 z-10 rounded-2xl border bg-popover p-3 pl-4 shadow-float", !dirty && !problem && "hidden")}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p role={problem ? "alert" : undefined} className={cn("min-w-0 flex-1 basis-48 font-medium text-pretty", problem && "text-destructive")}>
              {problem ?? "You have changes that are not saved."}
            </p>
            <Button disabled={pending || !dirty} onClick={() => save(published)}>{pending ? "Saving…" : "Save changes"}</Button>
          </div>
        </div>
      </div>
      {look}
      <AddLinkDialog host={host} taken={new Set(items.map((item) => item.link.id))} onAdd={add} open={open === "add"} onOpenChange={(next) => setOpen(next ? "add" : null)} />
      <RenameDialog host={host} name={page.name} open={open === "rename"} onOpenChange={(next) => setOpen(next ? "rename" : null)} />
    </div>
  );
}
