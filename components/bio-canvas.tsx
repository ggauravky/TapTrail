"use client";

import { Accessibility, KeyboardSensor, PointerActivationConstraints, PointerSensor, type DragEndEvent, type DragOverEvent } from "@dnd-kit/dom";
import { DragDropProvider } from "@dnd-kit/react";
import { isSortable, useSortable } from "@dnd-kit/react/sortable";
import { Clock, EyeOff, GripVertical, TriangleAlert } from "lucide-react";
import { useRef } from "react";
import { closedNote } from "@/components/bio-card-form";
import { timeNote } from "@/components/bio-schedule";
import { backdropOf, coverOf, faceOf, photoUrl, type Links } from "@/components/bio-parts";
import { isTop, kindNames, pictureSizes, sizes, type Card, type Design, type Size } from "@/lib/bio/design";
import { backdropHtml, cardClass, cardHtml, coverHtml, iconHtml, themeClass, topClass, whoHtml } from "@/lib/bio/view";
import { cn } from "cn";

/** What to call a card when its title is missing or says nothing. */
export const cardName = (card: Card) => ("title" in card && card.title) || (card.kind === "text" && card.text.slice(0, 40)) || (card.kind === "image" && (card.caption || card.alt)) || kindNames[card.kind];

/** A mouse drags at once. A finger has to rest first, so that swiping still scrolls the page. */
const sensors = [
  PointerSensor.configure({
    activationConstraints: (event) =>
      event.pointerType === "touch"
        ? [new PointerActivationConstraints.Delay({ value: 260, tolerance: 8 })]
        : [new PointerActivationConstraints.Distance({ value: 6 })],
    activatorElements: (source) => [source.element],
    preventActivation: (event) => event.target instanceof Element && event.target.closest("[data-no-drag]") !== null,
  }),
  KeyboardSensor,
];

/** The size whose outline is nearest to the pulled corner. */
function sizeFor(width: number, height: number, column: number): Size {
  if (width < column * 1.45) return "small";
  return height > 165 ? "large" : "wide";
}

function Tile({ card, index, count, links, counts, lit, chosen, problem, onChoose, onSize, onPause }: {
  card: Card; index: number; count: number; links: Links; counts: boolean; lit: boolean; chosen: boolean; problem: boolean;
  onChoose: () => void; onSize: (size: Size) => void; onPause: () => void;
}) {
  const { ref, handleRef, isDragging } = useSortable({ id: card.id, index });
  const tile = useRef<HTMLLIElement | null>(null);
  const face = faceOf(card, links, counts);
  const closed = closedNote(card, links);
  // A picture stays on the page when its link is closed.
  const gone = closed !== null && card.kind !== "image" && card.kind !== "gallery";
  const later = timeNote(card);
  const name = cardName(card);

  const resize = (event: React.PointerEvent<HTMLSpanElement>) => {
    const box = tile.current?.getBoundingClientRect();
    const grid = tile.current?.parentElement?.getBoundingClientRect();
    if (event.button !== 0 || !box || !grid) return;
    event.preventDefault();
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    const { clientX, clientY } = event;
    const follow = (now: PointerEvent) => onSize(sizeFor(box.width + now.clientX - clientX, box.height + now.clientY - clientY, grid.width / 2));
    const stop = () => {
      handle.removeEventListener("pointermove", follow);
      handle.removeEventListener("pointerup", stop);
      handle.removeEventListener("pointercancel", stop);
      onPause();
    };
    handle.addEventListener("pointermove", follow);
    handle.addEventListener("pointerup", stop);
    handle.addEventListener("pointercancel", stop);
  };

  return (
    <li
      ref={(element) => {
        tile.current = element;
        ref(element);
      }}
      data-card={card.id}
      className={cn(
        cardClass(face),
        lit && "lit",
        "group relative touch-pan-y rounded-(--radius) outline-2 outline-offset-4 outline-transparent select-none [-webkit-touch-callout:none]",
        "hover:outline-(--line) has-focus-visible:outline-(--ring)",
        chosen && "outline-(--ring)",
        problem && "outline-red-600 dark:outline-red-400",
        isDragging && "z-2 opacity-90",
      )}
    >
      <div inert className={cn("grid min-w-0", (card.hidden || gone || later) && "opacity-45")} dangerouslySetInnerHTML={{ __html: cardHtml(emptyWords(face)) }} />
      <button
        type="button"
        aria-pressed={chosen}
        aria-label={`Edit ${name}. ${kindNames[card.kind]}, ${(card.kind === "image" ? pictureSizes : sizes)[card.size].toLowerCase()}, ${index + 1} of ${count}${card.hidden ? ", hidden" : ""}${later ? `, ${later.toLowerCase()}` : ""}${closed ? `. ${closed}` : ""}`}
        onClick={onChoose}
        className="absolute inset-0 cursor-grab rounded-(--radius) outline-none active:cursor-grabbing"
      />
      {card.hidden || closed || later ? (
        <span aria-hidden="true" className="pointer-events-none absolute -top-2.5 left-3 flex items-center gap-1.5 rounded-full bg-foreground px-2.5 py-0.5 text-sm font-semibold text-background">
          {card.hidden ? <EyeOff className="size-3.5" /> : later ? <Clock className="size-3.5" /> : <TriangleAlert className="size-3.5" />}
          {card.hidden ? "Hidden" : later ? later : gone ? "Not shown" : "Link closed"}
        </span>
      ) : null}
      <button
        ref={handleRef}
        type="button"
        aria-label={`Move ${name}`}
        className={cn(
          "absolute -top-3 right-2 grid size-8 cursor-grab touch-none place-items-center rounded-full bg-foreground text-background shadow-card transition-opacity outline-none focus-visible:opacity-100 focus-visible:ring-3 focus-visible:ring-ring/60 pointer-coarse:size-10",
          chosen ? "opacity-100" : "opacity-0 group-hover:opacity-100 pointer-coarse:pointer-events-none",
        )}
      >
        <GripVertical aria-hidden="true" className="size-4" />
      </button>
      {chosen && card.kind !== "heading" ? (
        // For mouse and finger. The size buttons in the form do the same for everyone.
        <span
          aria-hidden="true"
          data-no-drag=""
          onPointerDown={resize}
          className="absolute -right-3 -bottom-3 grid size-9 cursor-nwse-resize touch-none place-items-center pointer-coarse:size-11"
        >
          <span className="size-4 rounded-full border-3 border-background bg-foreground shadow-card" />
        </span>
      ) : null}
    </li>
  );
}

/** A profile in the row of icons. Its form moves it, so the row needs no dragging. */
function Dot({ card, place, count, links, chosen, problem, onChoose }: { card: Card; place: number; count: number; links: Links; chosen: boolean; problem: boolean; onChoose: () => void }) {
  const closed = closedNote(card, links);
  const later = timeNote(card);
  return (
    <li data-card={card.id} className={cn("relative rounded-full outline-2 outline-offset-3 outline-transparent has-focus-visible:outline-current", chosen && "outline-current", problem && "outline-red-600 dark:outline-red-400")}>
      <div inert className={cn((card.hidden || closed || later) && "opacity-40")} dangerouslySetInnerHTML={{ __html: iconHtml(faceOf(card, links, false)) }} />
      <button
        type="button"
        aria-pressed={chosen}
        aria-label={`Edit ${cardName(card)}. Icon ${place} of ${count}${card.hidden ? ", hidden" : ""}${later ? `, ${later.toLowerCase()}` : ""}${closed ? `. ${closed}` : ""}`}
        title={cardName(card)}
        onClick={onChoose}
        className="absolute inset-0 cursor-pointer rounded-full outline-none"
      />
      {card.hidden || closed || later ? (
        <span aria-hidden="true" className="pointer-events-none absolute -top-1 -right-1 grid size-5 place-items-center rounded-full bg-foreground text-background">
          {card.hidden ? <EyeOff className="size-3" /> : later ? <Clock className="size-3" /> : <TriangleAlert className="size-3" />}
        </span>
      ) : null}
    </li>
  );
}

/** An empty card still shows what belongs on it. */
const emptyWords = (face: ReturnType<typeof faceOf>) =>
  face.kind === "text" && !face.text ? { ...face, text: "Your text" } : face.kind === "heading" && !face.title ? { ...face, title: "Your heading" } : face;

/** The page as a grid of cards that can be dragged, pulled larger and pressed to edit. */
export function Canvas({ name, design, links, chosen, problem, onChoose, onProfile, onMove, onSize, onPause, className, children }: {
  name: string; design: Design; links: Links; chosen: string | null; problem: string | null;
  onChoose: (id: string) => void; onProfile: () => void; onMove: (from: number, to: number) => void;
  onSize: (id: string, size: Size) => void; onPause: () => void; className?: string; children?: React.ReactNode;
}) {
  const icons = design.cards.filter(isTop);
  const cards = design.cards.filter((card) => !isTop(card));
  const cover = coverOf(design);
  // Places in the grid, as places in the whole list.
  const at = (place: number) => design.cards.indexOf(cards[place]);
  return (
    <div className={cn(themeClass(design.theme, design.backdrop !== null), className)}>
      {design.backdrop ? <div inert className="contents" dangerouslySetInnerHTML={{ __html: backdropHtml(backdropOf(design)) }} /> : null}
      <div className="page">
        <div className={topClass(cover)}>
          {cover ? <div inert className="contents" dangerouslySetInnerHTML={{ __html: coverHtml(cover) }} /> : null}
          <button type="button" aria-label="Edit pictures, name and text" onClick={onProfile} className="block w-full cursor-pointer rounded-2xl outline-2 outline-offset-8 outline-transparent hover:outline-(--line) focus-visible:outline-(--ring)">
            <div inert dangerouslySetInnerHTML={{ __html: whoHtml({ name, title: design.title.trim() || null, about: design.about.trim() || null, photo: design.photo && photoUrl(design.photo) }) }} />
          </button>
          {icons.length > 0 ? (
            <ul className="icons">
              {icons.map((card, place) => (
                <Dot key={card.id} card={card} place={place + 1} count={icons.length} links={links} chosen={chosen === card.id} problem={problem === card.id} onChoose={() => onChoose(card.id)} />
              ))}
            </ul>
          ) : null}
        </div>
        <DragDropProvider
          sensors={sensors}
          plugins={(defaults) => [
            ...defaults,
            Accessibility.configure({
              announcements: {
                dragstart: () => "Picked up. Use the arrow keys to move it, space to put it down, escape to cancel.",
                dragover: ({ operation: { source } }: DragOverEvent) => (isSortable(source) ? `Place ${source.index + 1} of ${cards.length}.` : undefined),
                dragend: ({ operation: { source }, canceled }: DragEndEvent) => (canceled ? "Moving cancelled." : isSortable(source) ? `Put down at place ${source.index + 1} of ${cards.length}.` : undefined),
              },
              screenReaderInstructions: { draggable: "Press space to pick this card up, then move it with the arrow keys." },
            }),
          ]}
          onDragEnd={({ operation: { source }, canceled }) => {
            if (!canceled && isSortable(source) && source.initialIndex !== source.index) onMove(at(source.initialIndex), at(source.index));
          }}
        >
          {cards.length > 0 ? (
            <ul>
              {cards.map((card, index) => (
                <Tile
                  key={card.id}
                  card={card}
                  index={index}
                  count={cards.length}
                  links={links}
                  counts={design.showCounts}
                  lit={design.highlight === card.id}
                  chosen={chosen === card.id}
                  problem={problem === card.id}
                  onChoose={() => onChoose(card.id)}
                  onSize={(size) => onSize(card.id, size)}
                  onPause={onPause}
                />
              ))}
            </ul>
          ) : null}
        </DragDropProvider>
        {children}
      </div>
    </div>
  );
}
