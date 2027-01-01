"use client";

import { useId, useMemo } from "react";
import { faceWith, isShown, withAddresses, type LinkFacts } from "@/lib/bio/cards";
import { hasLink, inTime, type Card, type Design } from "@/lib/bio/design";
import type { EditorLink } from "@/lib/bio/queries";
import { bioBody, themeClass, type ViewCard } from "@/lib/bio/view";
import { cn } from "cn";

/** Pieces that the parts of the bio page editor share. */

export type Links = Record<string, EditorLink>;
export type Change = (to: (now: Design) => Design, group?: string) => void;

export const photoUrl = (id: string) => `/api/bio/photo/${id}`;
const hostOf = (address: string) => (URL.canParse(address) ? new URL(address).hostname : null);

/** The same facts that the public page gets from the database. */
export const factsOf = (link: EditorLink, counts: boolean): LinkFacts => ({
  code: link.code,
  open: link.state === "on",
  host: link.locked || link.clickLimit !== null || link.image ? null : hostOf(link.destination),
  locked: link.locked,
  image: link.image !== null,
  clicks: counts ? link.clicks : null,
});

/** The large picture at the top, as the editor may open it. */
export const coverOf = ({ cover }: Design) => cover && { ...cover, image: photoUrl(cover.image) };

/** The picture behind the page, the same way. */
export const backdropOf = ({ backdrop }: Design) => backdrop && { ...backdrop, image: photoUrl(backdrop.image) };

const linkOf = (card: Card, links: Links, counts: boolean) => {
  const link = hasLink(card) ? links[card.linkId] : undefined;
  return link && factsOf(link, counts);
};
export function faceOf(card: Card, links: Links, counts: boolean): ViewCard {
  return withAddresses(faceWith(card, (id) => links[id] && factsOf(links[id], counts)), photoUrl);
}

/** What visitors would see, as small as it is drawn. It cannot be used, only looked at. */
export function Preview({ name, design, links, className }: { name: string; design: Design; links: Links; className?: string }) {
  const html = useMemo(
    () =>
      bioBody(
        {
          name,
          title: design.title.trim() || null,
          about: design.about.trim() || null,
          photo: design.photo && photoUrl(design.photo),
          cover: coverOf(design),
          backdrop: backdropOf(design),
          theme: design.theme,
          cards: design.cards
            .filter((card) => inTime(card) && isShown(card, linkOf(card, links, design.showCounts)))
            .map((card) => ({ ...faceOf(card, links, design.showCounts), lit: card.id === design.highlight })),
        },
        true,
      ),
    [name, design, links],
  );
  return (
    // Two elements: the outer one may scroll, and the picture behind the page is as tall as the inner one.
    <div inert className={cn("relative grid", className)}>
      <div className={cn(themeClass(design.theme, design.backdrop !== null), "mine min-w-0")} dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}

/** A few words to choose one from. */
export function Options<Value extends string>({ label, options, value, onChange }: { label: string; options: Record<Value, string>; value: Value; onChange: (value: Value) => void }) {
  const name = useId();
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(options) as Value[]).map((option) => (
          <label
            key={option}
            className="relative flex min-h-11 cursor-pointer items-center rounded-full border border-input bg-background px-4 font-medium transition-colors duration-150 hover:bg-accent has-checked:border-trail has-checked:bg-trail-tint has-focus-visible:ring-3 has-focus-visible:ring-ring/60 lg:min-h-9 lg:px-3.5"
          >
            <input type="radio" name={name} checked={value === option} onChange={() => onChange(option)} className="sr-only" />
            {options[option]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export const newId = () => crypto.randomUUID().slice(0, 8);
