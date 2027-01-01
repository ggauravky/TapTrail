"use client";

import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Copy, Eye, EyeOff, Link2, Trash2, Unlink } from "lucide-react";
import { useId, useState } from "react";
import { GalleryFields } from "@/components/bio-gallery";
import { Schedule } from "@/components/bio-schedule";
import { FocusField } from "@/components/bio-focus";
import { Options, type Links } from "@/components/bio-parts";
import { PictureField } from "@/components/bio-photo";
import { Field } from "@/components/field";
import { leadsTo } from "@/components/link-actions";
import { Toggle } from "@/components/studio-parts";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { asKind } from "@/lib/bio/cards";
import { CARD_TEXT_MAX, gallerySizes, hasLink, isLinkCard, isTop, kindNames, MIDDLE, NOTE_MAX, pictureSizes, shapes, sizes, words, type Card, type GalleryPicture } from "@/lib/bio/design";
import { iconNames, icons, iconSvg, type IconName } from "@/lib/bio/icons";
import { ITEM_TITLE_MAX } from "@/lib/bio/limits";
import type { LinkState } from "@/lib/links/state";
import { cn } from "cn";

const closedNotes: Partial<Record<LinkState, string>> = {
  off: "This link is off",
  blocked: "TapTrail disabled this link",
  expired: "This link has expired",
  full: "This link reached its click limit",
};

/** Why visitors cannot use the link of a card, or null. A picture stays on the page without its link. */
export function closedNote(card: Card, links: Links): string | null {
  if (card.kind === "gallery") {
    const shut = card.pictures.filter(({ linkId }) => linkId && links[linkId]?.state !== "on").length;
    return shut > 0 ? `${shut === 1 ? "The link of one picture is" : `The links of ${shut} pictures are`} closed, so visitors see ${shut === 1 ? "it" : "them"} without a link.` : null;
  }
  if (!hasLink(card)) return null;
  const link = links[card.linkId];
  const why = link ? closedNotes[link.state] : "This link was deleted";
  return why ? `${why}, so visitors ${card.kind === "image" ? "see the picture without a link" : "do not see the card"}.` : null;
}

const Drawing = ({ name }: { name: IconName }) => <span aria-hidden="true" className="[&_svg]:size-5" dangerouslySetInnerHTML={{ __html: iconSvg(name) }} />;

function IconField({ value, onChange }: { value: IconName | "none" | null; onChange: (icon: IconName | "none" | null) => void }) {
  const name = useId();
  const [all, setAll] = useState(false);
  const [search, setSearch] = useState("");
  const words = search.trim().toLowerCase();
  const shown = iconNames.filter((icon) => icons[icon].label.toLowerCase().includes(words));
  const option = "relative grid size-11 cursor-pointer place-items-center rounded-lg border border-input bg-background transition-colors hover:bg-accent has-checked:border-trail has-checked:bg-trail-tint has-focus-visible:ring-3 has-focus-visible:ring-ring/60";
  return (
    <div>
      <Options
        label="Icon"
        options={{ auto: "From the address", none: "None", own: value && value !== "none" ? icons[value].label : "Choose" }}
        value={all || (value && value !== "none") ? "own" : value === "none" ? "none" : "auto"}
        onChange={(next) => {
          setAll(next === "own");
          if (next !== "own") onChange(next === "none" ? "none" : null);
        }}
      />
      {all || (value && value !== "none") ? (
        <div className="mt-3">
          <input
            type="search"
            aria-label="Search icons"
            placeholder="Search, for example “music”"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="h-11 w-full rounded-lg border border-input bg-background px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/60"
          />
          <fieldset className="mt-2">
            <legend className="sr-only">Icons</legend>
            <div className="grid max-h-52 grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-1.5 relative overflow-y-auto overscroll-contain p-1">
              {shown.map((icon) => (
                <label key={icon} title={icons[icon].label} className={option}>
                  <input type="radio" name={name} aria-label={icons[icon].label} checked={value === icon} onChange={() => onChange(icon)} className="sr-only" />
                  <Drawing name={icon} />
                </label>
              ))}
            </div>
            {shown.length === 0 ? <p className="text-sm text-muted-foreground">No icon has this name.</p> : null}
          </fieldset>
        </div>
      ) : null}
    </div>
  );
}

export function TextArea({ label, value, max, rows = 3, hint, invalid, onChange, onBlur }: { label: string; value: string; max: number; rows?: number; hint?: string; invalid?: boolean; onChange: (value: string) => void; onBlur?: () => void }) {
  const id = useId();
  return (
    <div className="space-y-2">
      <Label htmlFor={id} className="text-base font-semibold">{label}</Label>
      <textarea
        id={id}
        rows={rows}
        dir="auto"
        maxLength={max}
        value={value}
        aria-invalid={invalid || undefined}
        aria-describedby={`${id}-hint`}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/60 aria-invalid:border-destructive"
      />
      <p id={`${id}-hint`} className="text-sm text-muted-foreground tabular-nums">{hint ? `${hint} ` : ""}{value.length} of {max} characters</p>
    </div>
  );
}

export type CardTools = { onMove: (by: -1 | 1) => void; onDuplicate: () => void; onRemove: () => void; /** Opens the list of links for a picture card, or for one picture of a gallery. */ onPickLink: (picture?: string) => void; onAppend: (picture: GalleryPicture) => void; onHighlight: (on: boolean) => void };

/** Everything about one card. Beside the page on wide screens, in a sheet on phones. */
export function CardForm({
  card, links, place, count, images, lit, picking, problem, onChange, onPause, onMove, onDuplicate, onRemove, onPickLink, onAppend, onHighlight,
}: {
  card: Card;
  links: Links;
  place: number;
  count: number;
  images: boolean;
  lit: boolean;
  picking: string | null;
  problem: string | null;
  onChange: (to: Card, group?: string) => void;
  onPause: () => void;
} & CardTools) {
  const link = hasLink(card) ? links[card.linkId] : undefined;
  const closed = closedNote(card, links);
  const top = isTop(card);
  const textOf = (field: string) => `${card.id} ${field}`;
  return (
    <div className="space-y-5">
      {problem ? <p role="alert" className="font-semibold text-destructive">{problem}</p> : null}
      {closed ? <p className="text-pretty text-destructive">{closed}</p> : null}
      {card.kind === "text" ? (
        <TextArea label="Text" value={card.text} max={CARD_TEXT_MAX} rows={5} invalid={problem !== null && !card.text.trim()} onBlur={onPause} onChange={(text) => onChange({ ...card, text }, textOf("text"))} />
      ) : null}
      {"title" in card ? (
        <Field
          name="title"
          label={card.kind === "heading" ? "Heading" : "Title"}
          autoComplete="off"
          dir="auto"
          maxLength={ITEM_TITLE_MAX}
          value={card.title}
          error={problem && !card.title.trim() ? problem : undefined}
          onBlur={onPause}
          onChange={(event) => onChange({ ...card, title: event.target.value }, textOf("title"))}
        />
      ) : null}
      {"note" in card ? (
        <Field
          name="note"
          label="Second line (optional)"
          autoComplete="off"
          dir="auto"
          maxLength={NOTE_MAX}
          value={card.note}
          hint="Without one, the card shows the website."
          onBlur={onPause}
          onChange={(event) => onChange({ ...card, note: event.target.value }, textOf("note"))}
        />
      ) : null}
      {card.kind === "image" ? (
        <>
          {images ? <PictureField label="Picture" use="card" picture={card.image} onChange={(image, ratio) => onChange({ ...card, image, ratio, ...MIDDLE })} /> : null}
          <div>
            <p className="font-semibold">Link (optional)</p>
            {card.linkId ? null : <p className="mt-1 text-sm text-pretty text-muted-foreground">Visitors who press the picture go to it, and the click is counted.</p>}
            <div className="mt-2 flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => onPickLink()}><Link2 aria-hidden="true" /> {card.linkId ? "Change link" : "Add a link"}</Button>
              {card.linkId ? <Button variant="ghost" onClick={() => onChange({ ...card, linkId: null })}><Unlink aria-hidden="true" /> Remove link</Button> : null}
            </div>
          </div>
          <Field
            name="caption"
            label="Title (optional)"
            autoComplete="off"
            dir="auto"
            maxLength={ITEM_TITLE_MAX}
            value={card.caption}
            onBlur={onPause}
            onChange={(event) => onChange({ ...card, caption: event.target.value }, textOf("caption"))}
          />
          {card.caption ? <Options label="Show the title" options={words} value={card.words} onChange={(next) => onChange({ ...card, words: next })} /> : null}
          <Options label="Shape" options={shapes} value={card.shape} onChange={(shape) => onChange({ ...card, shape })} />
          {card.image && card.shape !== "original" ? (
            <FocusField picture={card.image} x={card.x} y={card.y} onPause={onPause} onChange={(focus) => onChange({ ...card, ...focus }, textOf("focus"))} />
          ) : null}
          <Field
            name="alt"
            label="What it shows"
            autoComplete="off"
            dir="auto"
            maxLength={NOTE_MAX}
            value={card.alt}
            hint="Read aloud to people who cannot see it."
            onBlur={onPause}
            onChange={(event) => onChange({ ...card, alt: event.target.value }, textOf("alt"))}
          />
        </>
      ) : null}
      {card.kind === "gallery" ? <GalleryFields card={card} links={links} start={picking} onChange={onChange} onAppend={onAppend} onPause={onPause} onPickLink={onPickLink} /> : null}
      {card.kind === "social" ? (
        <Options
          label="Place"
          options={{ icon: "Icon under your name", card: "Card" }}
          value={card.top ? "icon" : "card"}
          onChange={(next) => onChange({ ...card, top: next === "icon" })}
        />
      ) : null}
      {card.kind === "gallery" ? <Options label="Size" options={gallerySizes} value={card.size === "large" ? "large" : "wide"} onChange={(size) => onChange({ ...card, size })} /> : null}
      {card.kind !== "heading" && card.kind !== "gallery" && !top ? <Options label="Size" options={card.kind === "image" ? pictureSizes : sizes} value={card.size} onChange={(size) => onChange({ ...card, size })} /> : null}
      {isLinkCard(card) ? (
        <>
          <div className="space-y-2">
            <p className="font-semibold">Card type</p>
            <Select
              label="Card type"
              value={card.kind}
              options={[["link", kindNames.link], ["featured", kindNames.featured], ["social", kindNames.social]]}
              onChange={(kind) => onChange(asKind(card, kind as "link" | "featured" | "social"))}
            />
          </div>
          <IconField key={card.id} value={card.icon} onChange={(icon) => onChange({ ...card, icon })} />
          {images ? <PictureField label="Own logo or picture (optional)" hint="Shown instead of the icon. Large and featured cards show it big." use="card" picture={card.image} onChange={(image) => onChange({ ...card, image })} /> : null}
        </>
      ) : null}
      {link ? (
        <p className="text-sm break-words text-muted-foreground">
          <a href={`/dashboard/links/${link.id}`} className="font-semibold text-trail underline underline-offset-3">{link.code}</a> leads to {leadsTo(link)}.{" "}
          {link.clicks.toLocaleString("en")} {link.clicks === 1 ? "click" : "clicks"} from this page.
          {link.locked ? " Visitors need its password." : ""}
        </p>
      ) : null}
      <div className="space-y-4 border-t pt-4">
        {(hasLink(card) || lit) && !top ? (
          <div>
            <Toggle label="Highlight this card" checked={lit} onChange={onHighlight} />
            <p className="text-sm text-pretty text-muted-foreground">It gets a ring that pulses twice when the page opens. Only one card can have it.</p>
          </div>
        ) : null}
        <Schedule card={card} onChange={(dates) => onChange({ ...card, ...dates })} />
      </div>
      <div className={cn("-mx-2 flex flex-wrap border-t pt-3")}>
        {/* Not `disabled`, which would take the focus away at the first and last place. */}
        <Button variant="ghost" aria-disabled={place === 0} onClick={() => place > 0 && onMove(-1)} className="px-3 aria-disabled:opacity-40">
          {top ? <ArrowLeft aria-hidden="true" /> : <ArrowUp aria-hidden="true" />} {top ? "Move earlier" : "Move up"}
        </Button>
        <Button variant="ghost" aria-disabled={place === count - 1} onClick={() => place < count - 1 && onMove(1)} className="px-3 aria-disabled:opacity-40">
          {top ? <ArrowRight aria-hidden="true" /> : <ArrowDown aria-hidden="true" />} {top ? "Move later" : "Move down"}
        </Button>
        <Button variant="ghost" onClick={onDuplicate} className="px-3">
          <Copy aria-hidden="true" /> Duplicate
        </Button>
        <Button variant="ghost" onClick={() => onChange({ ...card, hidden: !card.hidden })} className="px-3">
          {card.hidden ? <Eye aria-hidden="true" /> : <EyeOff aria-hidden="true" />} {card.hidden ? "Show" : "Hide"}
        </Button>
        <Button variant="ghost" onClick={onRemove} className="px-3 text-destructive">
          <Trash2 aria-hidden="true" /> Remove
        </Button>
      </div>
    </div>
  );
}
