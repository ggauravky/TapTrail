"use client";

import { ArrowLeft, ChartNoAxesColumn, Check, Copy, Ellipsis, Eye, GalleryHorizontal, Heading, ImageIcon, Link2, Moon, Palette, Pencil, Plus, QrCode, Redo2, RotateCcw, Share2, Star, Sun, Text, Undo2, UserRound, WifiOff, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import { AddLinkDialog } from "@/components/bio-add-link";
import { Canvas, cardName } from "@/components/bio-canvas";
import { CardForm, TextArea } from "@/components/bio-card-form";
import { DesignPanel } from "@/components/bio-design-panel";
import { Guide } from "@/components/bio-guide";
import { RenameDialog } from "@/components/bio-name";
import { FocusField } from "@/components/bio-focus";
import { factsOf, newId, Options, Preview, type Links } from "@/components/bio-parts";
import { PictureField } from "@/components/bio-photo";
import { Field } from "@/components/field";
import { panel } from "@/components/panel";
import { Toggle } from "@/components/studio-parts";
import { toast } from "@/components/toaster";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/ui/menu";
import { useBioDraft } from "@/components/use-bio-draft";
import { useCopy } from "@/components/use-copy";
import { answer } from "@/lib/answer";
import { getChoice, publicDesign, takeOffline } from "@/lib/bio/actions";
import { duplicated, firstTitle } from "@/lib/bio/cards";
import { CARDS_MAX, coverLooks, GALLERY_MAX, isTop, kindNames, linkItems, MIDDLE, type Card, type CardKind, type Theme } from "@/lib/bio/design";
import { ABOUT_MAX, ITEMS_MAX, PAGE_TITLE_MAX } from "@/lib/bio/limits";
import { moved } from "@/lib/bio/order";
import { bioPath } from "@/lib/bio/paths";
import type { Choice, EditorPage } from "@/lib/bio/queries";
import { BIO_STYLE, themeCss } from "@/lib/bio/view";
import { cn } from "cn";

const NONE = new Set<string>();
type Tab = "cards" | "design" | "profile";
type LinkKind = "link" | "featured" | "social";
const addable: { kind: CardKind; icon: typeof Link2; text: string }[] = [
  { kind: "link", icon: Link2, text: "One of yours, or a new address" },
  { kind: "social", icon: Share2, text: "Instagram, GitHub and others, as an icon under your name" },
  { kind: "featured", icon: Star, text: "The one that matters most, in your main colour" },
  { kind: "heading", icon: Heading, text: "A title above a group of cards" },
  { kind: "text", icon: Text, text: "A few lines of your own" },
  { kind: "image", icon: ImageIcon, text: "As large as you like, with a link if you want" },
  { kind: "gallery", icon: GalleryHorizontal, text: "Up to ten pictures to swipe through, each with its own link" },
];

const wide = "(min-width: 64rem)";
const useWide = () =>
  useSyncExternalStore(
    (changed) => {
      const query = window.matchMedia(wide);
      query.addEventListener("change", changed);
      return () => query.removeEventListener("change", changed);
    },
    () => window.matchMedia(wide).matches,
    () => true,
  );

/** True while someone types, when Ctrl+Z belongs to the field. */
const inField = (target: EventTarget | null) => target instanceof HTMLElement && target.matches("input:not([type=radio],[type=checkbox]), textarea, select");

export function BioEditor({ page, host, url, images }: { page: EditorPage; host: string; url: string; images: boolean }) {
  const router = useRouter();
  const draft = useBioDraft(page);
  const { design, change, pause, undo, redo, saving } = draft;
  const isWide = useWide();
  const [links, setLinks] = useState<Links>(page.links);
  const [tab, setTab] = useState<Tab>("cards");
  const [chosen, setChosen] = useState<string | null>(null);
  const [problem, setProblem] = useState<{ card: string | null; message: string } | null>(null);
  const [sheet, setSheet] = useState<"add" | "card" | "design" | "profile" | null>(null);
  /** The picture of a gallery that the chosen link is for. */
  const [picking, setPicking] = useState<string | null>(null);
  const [adding, setAdding] = useState<LinkKind | "picture" | null>(null);
  const [asking, setAsking] = useState<"rename" | "qr" | "offline" | null>(null);
  const [view, setView] = useState<"edit" | "preview">("edit");
  const [night, setNight] = useState<boolean | null>(null);
  const [trying, setTrying] = useState<Theme | null>(null);
  const [online, setOnline] = useState(page.published);
  const [busy, setBusy] = useState(false);
  const [guided, setGuided] = useState(page.fresh);
  const [said, setSaid] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const address = `${host}${bioPath(page.name)}`;
  const [copied, copy] = useCopy(url, "Address");

  const card = design.cards.find(({ id }) => id === chosen) ?? null;
  // Icons and cards are two lists for the person who moves them.
  const mates = card ? design.cards.filter((one) => isTop(one) === isTop(card)) : [];
  const place = card ? mates.indexOf(card) : -1;
  const shown = trying ? { ...design, theme: trying } : design;

  const choose = (id: string | null) => {
    setChosen(id);
    setTab("cards");
    setSheet(id && !isWide ? "card" : null);
  };
  const setCards = (to: (cards: Card[]) => Card[], group?: string) => change((now) => ({ ...now, cards: to(now.cards) }), group);
  const edit = (next: Card, group?: string) => {
    setProblem(null);
    setCards((cards) => cards.map((one) => (one.id === next.id ? next : one)), group);
  };
  const move = (from: number, to: number) => {
    if (!(to in design.cards)) return;
    setCards((cards) => moved(cards, from, to));
    const same = design.cards.filter((one) => isTop(one) === isTop(design.cards[from]));
    setSaid(`${cardName(design.cards[from])} is now at place ${same.indexOf(design.cards[to]) + 1} of ${same.length}.`);
  };
  const hasRoom = () => {
    if (design.cards.length < CARDS_MAX) return true;
    toast(`A page holds up to ${CARDS_MAX} cards.`, "error");
    return false;
  };
  const insert = (next: Card) => setCards((cards) => [...cards, next]);
  const show = (id: string) => requestAnimationFrame(() => root.current?.querySelector(`[data-card="${id}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" }));

  const add = (kind: CardKind) => {
    if (!hasRoom()) return;
    if (kind === "link" || kind === "featured" || kind === "social") {
      setSheet(null);
      return setAdding(kind);
    }
    const base = { id: newId(), hidden: false, from: null, until: null };
    const next: Card =
      kind === "heading" ? { ...base, kind, size: "wide", title: "" } : kind === "text" ? { ...base, kind, size: "wide", text: "" } : kind === "gallery" ? { ...base, kind, size: "wide", shape: "square", pictures: [] } : { ...base, kind, size: "wide", image: null, alt: "", caption: "", linkId: null, words: "over", shape: "original", ratio: null, ...MIDDLE };
    insert(next);
    choose(next.id);
    show(next.id);
  };
  /** Keeps what the page needs to know about a link. Null when it holds too many already. */
  const learn = (link: Choice) => {
    const items = linkItems(design);
    if (items.length >= ITEMS_MAX && !items.some(({ linkId }) => linkId === link.id)) {
      toast(`A page holds up to ${ITEMS_MAX} different links.`, "error");
      return null;
    }
    const known = { ...link, clicks: links[link.id]?.clicks ?? 0 };
    setLinks((now) => ({ ...now, [link.id]: known }));
    return known;
  };
  const closePicker = () => {
    setAdding(null);
    if (adding === "picture" && !isWide) setSheet("card");
  };
  const addLink = (link: Choice, kind: LinkKind) => {
    if (!hasRoom()) return;
    const known = learn(link);
    if (!known) return;
    const base = { id: newId(), hidden: false, from: null, until: null, linkId: link.id, title: firstTitle({ ...factsOf(known, false), title: link.image?.title }), icon: null, image: null };
    insert(kind === "social" ? { ...base, kind, size: "small", top: true } : { ...base, kind, size: "wide", note: "" });
    toast(`${kindNames[kind]} added`);
  };
  const remove = (id: string) => {
    const at = design.cards.findIndex((one) => one.id === id);
    setCards((cards) => cards.filter((one) => one.id !== id));
    setSaid(`${cardName(design.cards[at])} removed. Undo brings it back.`);
    choose(null);
  };
  const twin = (id: string) => {
    if (!hasRoom()) return;
    const fresh = newId();
    change((now) => duplicated(now, id, fresh));
    choose(fresh);
  };

  const publish = async () => {
    setBusy(true);
    setProblem(null);
    const reply = await draft.publish();
    setBusy(false);
    if (reply.ok) {
      setOnline(true);
      router.refresh();
      toast(reply.message ?? (online ? "Published. Visitors see it now." : "Your page is online."));
      return true;
    }
    if (reply.card) {
      choose(reply.card);
      show(reply.card);
    }
    if (reply.message) setProblem({ card: reply.card ?? null, message: reply.message });
    return false;
  };
  const stop = async () => {
    setBusy(true);
    const reply = await answer(takeOffline());
    setBusy(false);
    setAsking(null);
    if (reply.ok) {
      setOnline(false);
      router.refresh();
    }
    toast(reply.message ?? "Your page is offline.", reply.ok ? "done" : "error");
  };
  const goBack = async () => {
    const reply = await answer(publicDesign());
    if (!("design" in reply) || !reply.design) return toast(reply.message ?? "That did not work. Try again.", "error");
    const { design: live } = reply;
    setLinks((now) => ({ ...now, ...reply.links }));
    change(() => live);
    toast("Your draft is the public version again. Undo takes this back.");
  };

  const keys = useEffectEvent((event: KeyboardEvent) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || inField(event.target)) return;
    const key = event.key.toLowerCase();
    const run = key === "y" || (key === "z" && event.shiftKey) ? redo : key === "z" ? undo : null;
    if (!run) return;
    event.preventDefault();
    run();
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => keys(event);
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, []);

  // The editor fills a phone, so the page below must not scroll along.
  useEffect(() => {
    if (isWide || page.blocked || guided) return;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => void (document.body.style.overflow = overflow);
  }, [isWide, page.blocked, guided]);

  // "Add to bio page" in the popup of a new link leads here. Only the draft changes.
  const take = useEffectEvent((link: Choice) => {
    if (!linkItems(design).some(({ linkId }) => linkId === link.id)) addLink(link, "link");
  });
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("add");
    if (!id || page.blocked) return;
    window.history.replaceState(null, "", window.location.pathname);
    void answer(getChoice(id)).then((link) => {
      if (link && !("ok" in link)) return take(link);
      toast(link?.message ?? "This link is not among your own links.", "error");
    });
  }, [page.blocked]);

  const styles = (
    <style>{`${themeCss(night === null || shown.theme.mode !== "auto" ? shown.theme : { ...shown.theme, mode: night ? "dark" : "light" }, ".bio.mine")}\n${BIO_STYLE}`}</style>
  );

  if (page.blocked) {
    return (
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
        {styles}
        <div role="alert" className={cn(panel, "h-fit p-5 sm:p-6")}>
          <h2 className="text-xl font-semibold">TapTrail disabled this page</h2>
          <p className="mt-2 text-pretty text-muted-foreground">
            Nobody can open {address}, and you cannot change it. Your short links are not affected by this.
          </p>
        </div>
        <Preview name={page.name} design={design} links={links} className="max-h-[70dvh] [--view:70dvh] overflow-y-auto rounded-3xl border shadow-card" />
      </div>
    );
  }
  if (guided) {
    return (
      <>
        {styles}
        <Guide
          name={page.name}
          host={host}
          design={design}
          links={links}
          taken={new Set(linkItems(design).map(({ linkId }) => linkId))}
          onTheme={(theme) => change((now) => ({ ...now, theme }))}
          onAdd={(link) => addLink(link, "link")}
          onRemove={(id) => setCards((cards) => cards.filter((one) => one.id !== id))}
          busy={busy}
          problem={problem?.message ?? null}
          onPublish={async () => {
            if (await publish()) setGuided(false);
          }}
          onLeave={() => setGuided(false)}
        />
      </>
    );
  }

  const changed = !draft.isLive;
  const state =
    saving === "saved" ? (online ? (changed ? "Draft saved, not public yet" : "Published") : "Draft saved, page offline")
    : saving === "failed" ? (draft.newer ? "Changed in another place" : "Not saved yet")
    : "Saving…";
  const cardForm = card ? (
    <CardForm
      key={card.id}
      card={card}
      links={links}
      place={place}
      count={mates.length}
      images={images}
      problem={problem?.card === card.id ? problem.message : null}
      onChange={edit}
      onPause={pause}
      onMove={(by) => move(design.cards.indexOf(card), design.cards.indexOf(mates[place + by]))}
      onDuplicate={() => twin(card.id)}
      onRemove={() => remove(card.id)}
      lit={design.highlight === card.id}
      picking={picking}
      onHighlight={(on) => change((now) => ({ ...now, highlight: on ? card.id : null }))}
      onAppend={(picture) => setCards((cards) => cards.map((one) => (one.id === card.id && one.kind === "gallery" && one.pictures.length < GALLERY_MAX ? { ...one, pictures: [...one.pictures, picture] } : one)))}
      onPickLink={(picture) => {
        // One window at a time on a phone. closePicker() brings this one back.
        setSheet(null);
        setPicking(picture ?? null);
        setAdding("picture");
      }}
    />
  ) : null;
  const addList = (
    <ul className="grid gap-1.5">
      {addable.map(({ kind, icon: Icon, text }) => (
        <li key={kind}>
          <button
            type="button"
            onClick={() => add(kind)}
            className="flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-xl border bg-background px-3 py-2 text-left transition-colors outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60"
          >
            <Icon aria-hidden="true" className="size-5 shrink-0 text-trail" />
            <span className="min-w-0">
              <span className="block font-semibold">{kindNames[kind]}</span>
              <span className="block text-sm text-pretty text-muted-foreground">{text}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
  const tryTheme = (theme: Theme) => {
    setTrying(theme);
    setSheet(null);
    if (!isWide) setView("preview");
  };
  const designPanel = <DesignPanel design={design} images={images} change={change} onPause={pause} onTry={tryTheme} />;
  const profile = (
    <div className="space-y-5">
      {images ? <PictureField label="Photo" use="photo" picture={design.photo} onChange={(photo) => change((now) => ({ ...now, photo }))} /> : null}
      {images ? (
        <PictureField
          label="Cover (optional)"
          hint="A wide picture works best."
          use="card"
          picture={design.cover?.image ?? null}
          onChange={(image) => change((now) => ({ ...now, cover: image ? { look: now.cover?.look ?? "above", image, ...MIDDLE } : null }))}
        />
      ) : null}
      {design.cover ? (
        <>
          <Options label="Place of the cover" options={coverLooks} value={design.cover.look} onChange={(look) => change((now) => ({ ...now, cover: now.cover && { ...now.cover, look } }))} />
          <FocusField
            picture={design.cover.image}
            x={design.cover.x}
            y={design.cover.y}
            onPause={pause}
            onChange={(focus) => change((now) => ({ ...now, cover: now.cover && { ...now.cover, ...focus } }), "cover")}
          />
        </>
      ) : null}
      <Field
        name="page-title"
        label="Your name (optional)"
        autoComplete="off"
        dir="auto"
        maxLength={PAGE_TITLE_MAX}
        value={design.title}
        onBlur={pause}
        onChange={(event) => change((now) => ({ ...now, title: event.target.value }), "title")}
        hint={`Without one, the page shows @${page.name}.`}
      />
      <TextArea label="About you (optional)" value={design.about} max={ABOUT_MAX} onBlur={pause} onChange={(about) => change((now) => ({ ...now, about }), "about")} />
      <div className="border-t pt-4">
        <Toggle label="Show click counts to visitors" checked={design.showCounts} onChange={(showCounts) => change((now) => ({ ...now, showCounts }))} />
        <p className="text-sm text-pretty text-muted-foreground">
          They then see how often each link was opened from this page, up to ten minutes old. Countries, devices and clicks from other places always stay private.
        </p>
      </div>
      <div className="border-t pt-4">
        <p className="font-semibold">Address</p>
        <p className="mt-1 mb-2 break-all text-muted-foreground">{address}</p>
        <Button variant="outline" onClick={() => setAsking("rename")}><Pencil aria-hidden="true" /> Change name</Button>
      </div>
    </div>
  );

  const history = (
    <div className="flex">
      <Button variant="ghost" size="icon" aria-label="Undo" title="Undo" aria-disabled={!undo} onClick={() => undo?.()} className="aria-disabled:opacity-40"><Undo2 aria-hidden="true" /></Button>
      <Button variant="ghost" size="icon" aria-label="Redo" title="Redo" aria-disabled={!redo} onClick={() => redo?.()} className="aria-disabled:opacity-40"><Redo2 aria-hidden="true" /></Button>
    </div>
  );
  const more = (
    <Menu>
      <MenuTrigger render={<Button variant="outline" size="icon" aria-label="More for this page" />}><Ellipsis aria-hidden="true" /></MenuTrigger>
      <MenuContent>
        {online ? <MenuItem render={<a href={`${bioPath(page.name)}?view=public`} target="_blank" rel="noreferrer" />}><Eye aria-hidden="true" /> View as public</MenuItem> : null}
        <MenuItem onClick={copy}>{copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />} Copy address</MenuItem>
        <MenuItem onClick={() => setAsking("qr")}><QrCode aria-hidden="true" /> QR code</MenuItem>
        <MenuItem render={<Link href="/dashboard/bio/stats" />}><ChartNoAxesColumn aria-hidden="true" /> Clicks</MenuItem>
        {online && changed ? <MenuItem onClick={() => void goBack()}><RotateCcw aria-hidden="true" /> Back to the public version</MenuItem> : null}
        <MenuItem onClick={() => setAsking("rename")}><Pencil aria-hidden="true" /> Change name</MenuItem>
        {online ? <MenuItem onClick={() => setAsking("offline")}><X aria-hidden="true" /> Take offline</MenuItem> : null}
      </MenuContent>
    </Menu>
  );
  const publishButton = (
    <Button disabled={busy || (online && !changed)} onClick={() => void publish()}>
      {busy ? "Publishing…" : online && !changed ? "Published" : "Publish"}
    </Button>
  );
  const notices = (
    <>
      {draft.newer ? (
        <div role="alert" className="rounded-xl border border-destructive/50 bg-card p-4">
          <p className="font-semibold text-pretty">This page was changed in another tab or on another device.</p>
          <p className="mt-1 text-pretty text-muted-foreground">Nothing was overwritten. Which version do you want to go on with?</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              onClick={() => {
                setLinks((now) => ({ ...now, ...draft.newer?.links }));
                draft.settle("theirs");
              }}
            >
              Use the newer one
            </Button>
            <Button variant="outline" onClick={() => draft.settle("mine")}>Keep mine</Button>
          </div>
        </div>
      ) : draft.problem && saving === "failed" ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-destructive/50 bg-card p-4">
          <WifiOff aria-hidden="true" className="size-5 shrink-0 text-destructive" />
          <p className="min-w-0 flex-1 basis-60 text-pretty">{draft.problem} Your changes are still here, and TapTrail keeps trying. Leave this tab open.</p>
          <Button variant="outline" onClick={draft.save}>Try now</Button>
        </div>
      ) : null}
      {problem && !problem.card ? <p role="alert" className="rounded-xl border border-destructive/50 bg-card p-4 font-medium text-destructive">{problem.message}</p> : null}
      {trying ? (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-3 pl-4 shadow-float">
          <p className="min-w-0 flex-1 basis-40 font-medium">You are trying a look. Nothing is changed yet.</p>
          <Button
            onClick={() => {
              change((now) => ({ ...now, theme: trying }));
              setTrying(null);
              setView("edit");
              toast("New look. Undo brings the old one back.");
            }}
          >
            Use it
          </Button>
          <Button variant="outline" onClick={() => setTrying(null)}>Cancel</Button>
        </div>
      ) : null}
    </>
  );
  const canvas = (
    <Canvas
      name={page.name}
      design={shown}
      links={links}
      chosen={chosen}
      problem={problem?.card ?? null}
      onChoose={(id) => choose(id === chosen && isWide ? null : id)}
      onProfile={() => (isWide ? setTab("profile") : setSheet("profile"))}
      onMove={move}
      onSize={(id, pulled) => setCards((cards) => {
        // The height of a picture comes from its shape, so pulling only makes it wide or narrow.
        const kind = cards.find((one) => one.id === id)?.kind;
        const size = kind === "gallery" || (pulled === "large" && kind === "image") ? "wide" : pulled;
        return cards.some((one) => one.id === id && one.size !== size) ? cards.map((one) => (one.id === id ? { ...one, size } : one)) : cards;
      }, `${id} size`)}
      onPause={pause}
      className={cn("mine", isWide ? "min-h-[calc(100dvh-12rem)] rounded-2xl border [&_.back]:rounded-t-[0.95rem]! [&_.backdrop]:rounded-[0.95rem] [&_.behind]:rounded-t-[0.95rem]!" : "min-h-full pb-24")}
    >
      <button
        type="button"
        onClick={() => (isWide ? (choose(null), setSaid("Choose a kind of card on the left.")) : setSheet("add"))}
        className="add mt-(--gap) flex min-h-16 w-full cursor-pointer items-center justify-center gap-2 rounded-(--radius) border-2 border-dashed border-(--soft) font-semibold text-(--fg) outline-none hover:bg-(--tint) focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-(--fg)"
      >
        <Plus aria-hidden="true" className="size-5" />
        {design.cards.length === 0 ? "Add your first card" : "Add a card"}
      </button>
    </Canvas>
  );
  const lamp = shown.theme.mode === "auto" ? (
    <Button variant="ghost" size="icon" aria-label={night ? "Show in light mode" : "Show in dark mode"} title={night ? "Show in light mode" : "Show in dark mode"} onClick={() => setNight(!(night ?? document.documentElement.classList.contains("dark")))}>
      {night ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
    </Button>
  ) : null;
  const dialogs = (
    <>
      <AddLinkDialog
        title={adding === "picture" ? "Choose a link for the picture" : adding === "social" ? "Add a profile" : adding === "featured" ? "Add a featured link" : "Add a link"}
        text={adding === "social" ? "Paste the address of your profile under “New address”. Its logo comes along." : undefined}
        host={host}
        start={adding === "social" ? "new" : "mine"}
        taken={adding === "picture" ? NONE : new Set(linkItems(design).map(({ linkId }) => linkId))}
        onAdd={(link) => {
          if (adding !== "picture") return addLink(link, adding ?? "link");
          if ((card?.kind !== "image" && card?.kind !== "gallery") || !learn(link)) return;
          edit(card.kind === "image" ? { ...card, linkId: link.id } : { ...card, pictures: card.pictures.map((one) => (one.id === picking ? { ...one, linkId: link.id } : one)) });
          closePicker();
        }}
        open={adding !== null}
        onOpenChange={(next) => !next && closePicker()}
      />
      <RenameDialog host={host} name={page.name} open={asking === "rename"} onOpenChange={(next) => setAsking(next ? "rename" : null)} />
      <Dialog open={asking === "qr"} onOpenChange={(next) => setAsking(next ? "qr" : null)}>
        <DialogContent title="QR code of your page" description={address}>
          {/* eslint-disable-next-line @next/next/no-img-element -- a small drawing of our own */}
          <img src="/api/bio/qr?type=svg" alt={`QR code for ${address}`} width={240} height={240} className="mx-auto rounded-xl border bg-white" />
          {online ? null : <p className="mt-3 text-center text-pretty text-muted-foreground">The code opens your page once it is published.</p>}
          <div className="mt-5 grid grid-cols-2 gap-2">
            <a href="/api/bio/qr?type=png&download" download className={buttonVariants({ variant: "default" })}>PNG</a>
            <a href="/api/bio/qr?type=svg&download" download className={buttonVariants({ variant: "outline" })}>SVG, for print</a>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={asking === "offline"} onOpenChange={(next) => setAsking(next ? "offline" : null)}>
        <DialogContent title="Take your page offline?">
          <p className="text-pretty text-muted-foreground">Nobody can open it until you publish it again. Your cards, links and counts stay.</p>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={() => setAsking(null)}>Cancel</Button>
            <Button variant="destructive" disabled={busy} onClick={() => void stop()}>Take offline</Button>
          </div>
        </DialogContent>
      </Dialog>
      <p role="status" className="sr-only">{said}</p>
    </>
  );

  if (!isWide) {
    return (
      <div ref={root} className="fixed inset-0 z-40 flex flex-col bg-background">
        {styles}
        <header className="flex items-center gap-1 border-b px-2 pt-[env(safe-area-inset-top)]">
          <Link href="/dashboard" aria-label="Back to the dashboard" className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "my-2 shrink-0")}><ArrowLeft aria-hidden="true" /></Link>
          <div className="min-w-0 flex-1">
            <h1 className="truncate leading-tight font-semibold">Bio page</h1>
            <p role="status" className={cn("truncate text-sm leading-tight text-muted-foreground", saving === "failed" && "text-destructive")}>{state}</p>
          </div>
          {more}
          <span className="ml-1">{publishButton}</span>
        </header>
        <div className="flex items-center justify-between gap-2 border-b px-2 py-1.5">
          <fieldset className="grid w-48 grid-cols-2 gap-1 rounded-full bg-muted p-1">
            <legend className="sr-only">Edit or preview</legend>
            {(["edit", "preview"] as const).map((one) => (
              <label key={one} className="relative flex min-h-10 cursor-pointer items-center justify-center rounded-full font-semibold text-muted-foreground has-checked:bg-card has-checked:text-foreground has-checked:shadow-xs has-focus-visible:ring-3 has-focus-visible:ring-ring/60 dark:has-checked:bg-accent">
                <input type="radio" name="view" checked={view === one} onChange={() => setView(one)} className="sr-only" />
                {one === "edit" ? "Edit" : "Preview"}
              </label>
            ))}
          </fieldset>
          <div className="flex">{view === "preview" ? lamp : history}</div>
        </div>
        <div className="empty:hidden space-y-2 px-2 pt-2 not-empty:pb-2">{notices}</div>
        <div key={view} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {view === "edit" ? canvas : <Preview name={page.name} design={shown} links={links} className="min-h-full" />}
        </div>
        {view === "edit" ? (
          <nav aria-label="Edit your page" className="grid grid-cols-3 border-t bg-background pb-[env(safe-area-inset-bottom)]">
            {([["add", "Add", Plus], ["design", "Design", Palette], ["profile", "Profile", UserRound]] as const).map(([id, label, Icon]) => (
              <button key={id} type="button" onClick={() => setSheet(id)} className="flex min-h-14 cursor-pointer flex-col items-center justify-center text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:ring-inset active:bg-accent">
                <Icon aria-hidden="true" className="size-5" />
                {label}
              </button>
            ))}
          </nav>
        ) : null}
        <Dialog open={sheet !== null && (sheet !== "card" || card !== null)} onOpenChange={(next) => !next && (setSheet(null), setChosen(null), pause())}>
          <DialogContent title={sheet === "add" ? "Add a card" : sheet === "design" ? "Design" : sheet === "profile" ? "Profile" : card ? kindNames[card.kind] : ""} className="max-h-[80dvh]">
            {sheet === "add" ? addList : sheet === "design" ? designPanel : sheet === "profile" ? profile : cardForm}
          </DialogContent>
        </Dialog>
        {dialogs}
      </div>
    );
  }

  return (
    // Less space below than other pages: with more, the panels slide under the bar at the end of the page.
    <div ref={root} className="-mb-20">
      {styles}
      <div className="sticky top-16 z-10 -mx-2 mb-4 flex flex-wrap items-center gap-2 bg-background px-2 py-2 before:absolute before:inset-x-0 before:bottom-full before:h-16 before:bg-background">
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl font-semibold tracking-tight">{address}</h1>
          <p role="status" className={cn("text-muted-foreground", saving === "failed" && "font-semibold text-destructive")}>{state}</p>
        </div>
        {history}
        {online ? (
          <a href={bioPath(page.name)} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline" })}><Eye aria-hidden="true" /> Open page</a>
        ) : null}
        {more}
        {publishButton}
      </div>
      <div className="mb-4 space-y-2 empty:hidden">{notices}</div>
      <div className="grid grid-cols-[18.5rem_minmax(0,1fr)] items-start gap-6 xl:grid-cols-[21rem_minmax(0,1fr)_22rem]">
        <section aria-label="Settings" className={cn(panel, "sticky top-36 flex max-h-[calc(100dvh-10rem)] flex-col")}>
          <fieldset className="m-3 mb-0 grid shrink-0 grid-cols-3 gap-1 rounded-full bg-muted p-1">
            <legend className="sr-only">What to change</legend>
            {(["cards", "design", "profile"] as const).map((one) => (
              <label key={one} className="relative flex min-h-9 cursor-pointer items-center justify-center rounded-full font-semibold text-muted-foreground has-checked:bg-card has-checked:text-foreground has-checked:shadow-xs has-focus-visible:ring-3 has-focus-visible:ring-ring/60 dark:has-checked:bg-accent">
                <input type="radio" name="tab" checked={tab === one} onChange={() => setTab(one)} className="sr-only" />
                {one === "cards" ? "Cards" : one === "design" ? "Design" : "Profile"}
              </label>
            ))}
          </fieldset>
          {/* A new one for each tab and card, so each starts at its top. "relative" keeps what is hidden in it inside. */}
          <div key={tab === "cards" ? (card?.id ?? tab) : tab} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
            {tab === "design" ? designPanel : tab === "profile" ? profile : card ? (
              <>
                <div className="mb-4 flex items-center justify-between gap-2">
                  <h2 className="text-lg font-semibold">{kindNames[card.kind]}</h2>
                  <Button variant="ghost" onClick={() => choose(null)} className="px-3">Done</Button>
                </div>
                {cardForm}
              </>
            ) : (
              <>
                <h2 className="text-lg font-semibold">Add a card</h2>
                <p className="mt-1 mb-3 text-sm text-pretty text-muted-foreground">Press a card to edit it. Drag it to move it, and pull its corner to resize it.</p>
                {addList}
              </>
            )}
          </div>
        </section>
        <section aria-label="Your page, to edit">{canvas}</section>
        <section aria-label="Preview on a phone" className="sticky top-36 max-xl:hidden">
          <div className="mb-2 flex h-10 items-center justify-between">
            <h2 className="font-semibold">On a phone</h2>
            {lamp}
          </div>
          <div className="overflow-hidden rounded-[2.25rem] border-8 border-foreground/85 shadow-float">
            <Preview name={page.name} design={shown} links={links} className="h-[min(42rem,calc(100dvh-14rem))] overflow-y-auto [--view:min(42rem,calc(100dvh-14rem))]" />
          </div>
        </section>
      </div>
      {dialogs}
    </div>
  );
}
