"use client";

import { Check, TriangleAlert } from "lucide-react";
import { useId, useState } from "react";
import { FocusField } from "@/components/bio-focus";
import { photoUrl, type Change } from "@/components/bio-parts";
import { PictureField } from "@/components/bio-photo";
import { Button } from "@/components/ui/button";
import { pixelsOf, useFromPixels } from "@/components/use-pixels";
import { DIM_MAX, DIM_SAFE, MIDDLE, type Backdrop, type Design, type Theme } from "@/lib/bio/design";
import { coloursFrom, dimFor } from "@/lib/bio/pixels";

function Dim({ backdrop, onChange, onPause }: { backdrop: Backdrop; onChange: (dim: number) => void; onPause: () => void }) {
  const id = useId();
  const needed = useFromPixels(backdrop.image, dimFor);
  const bright = needed !== null && backdrop.dim < needed;
  return (
    <div>
      <label htmlFor={id} className="font-semibold">Darken the picture</label>
      <div className="flex items-center gap-3">
        <input
          id={id}
          type="range"
          min={0}
          max={DIM_MAX}
          step={5}
          value={backdrop.dim}
          aria-valuetext={`${backdrop.dim} percent`}
          aria-describedby={`${id}-advice`}
          onChange={(event) => onChange(Number(event.target.value))}
          onPointerUp={onPause}
          onBlur={onPause}
          className="h-11 min-w-0 flex-1 cursor-pointer accent-trail"
        />
        <span aria-hidden="true" className="w-11 text-right tabular-nums">{backdrop.dim}%</span>
      </div>
      <div id={`${id}-advice`} role="status">
        {needed === null ? null : bright ? (
          <p className="flex gap-2 text-pretty text-destructive"><TriangleAlert aria-hidden="true" className="mt-1 size-4 shrink-0" /> Your name and headings are hard to read on this picture.</p>
        ) : (
          <p className="flex items-center gap-2 text-sm text-muted-foreground"><Check aria-hidden="true" className="size-4 shrink-0" /> The text is easy to read on this picture.</p>
        )}
      </div>
      {bright ? <Button variant="outline" className="mt-2" onClick={() => onChange(needed)}>Darken it enough</Button> : null}
    </div>
  );
}

/** The picture behind the whole page. */
export function BackdropField({ backdrop, change, onPause }: { backdrop: Backdrop | null; change: Change; onPause: () => void }) {
  const set = (part: Partial<Backdrop>, group?: string) => change((now) => ({ ...now, backdrop: now.backdrop && { ...now.backdrop, ...part } }), group);
  return (
    <div className="space-y-4">
      <PictureField
        label="Picture behind the page (optional)"
        hint="It stays in place while visitors scroll. Calm pictures work best."
        use="card"
        picture={backdrop?.image ?? null}
        onChange={(image) => change((now) => ({ ...now, backdrop: image ? { image, dim: now.backdrop?.dim ?? DIM_SAFE, ...MIDDLE } : null }))}
      />
      {backdrop ? (
        <>
          <Dim backdrop={backdrop} onPause={onPause} onChange={(dim) => set({ dim }, "backdrop dim")} />
          <FocusField picture={backdrop.image} x={backdrop.x} y={backdrop.y} onPause={onPause} onChange={(focus) => set(focus, "backdrop focus")} />
        </>
      ) : null}
    </div>
  );
}

const MOST = 6;
/** Pictures of the page, each once, with what they are. */
function sources({ photo, cover, backdrop, cards }: Design): [string, string][] {
  const all: [string | null | undefined, string][] = [
    [photo, "your photo"],
    [cover?.image, "the cover"],
    [backdrop?.image, "the picture behind the page"],
    ...cards.flatMap((card): [string | null, string][] =>
      card.kind === "gallery" ? card.pictures.map(({ image, caption, alt }) => [image, caption || alt || "a gallery picture"]) : card.kind === "image" ? [[card.image, card.caption || card.alt || "a picture card"]] : [],
    ),
  ];
  return [...new Map(all.filter((one): one is [string, string] => Boolean(one[0])).toReversed()).entries()].toReversed().slice(0, MOST);
}

/** Suggests colours that go with a picture. They are only tried on, like a template. */
export function PictureColours({ design, onTry }: { design: Design; onTry: (theme: Theme) => void }) {
  const [failed, setFailed] = useState(false);
  const found = sources(design);
  const read = async (id: string) => {
    setFailed(false);
    try {
      onTry({ ...design.theme, ...coloursFrom(await pixelsOf(id)) });
    } catch {
      setFailed(true);
    }
  };
  return (
    <div>
      <p className="font-semibold">Colours from a picture</p>
      <p className="mt-1 text-sm text-pretty text-muted-foreground">
        {found.length > 0 ? "Press a picture to try colours that go with it." : "Add a photo, a cover or a picture card, and TapTrail can suggest colours that go with it."}
      </p>
      {found.length > 0 ? (
        <ul className="mt-2 flex flex-wrap gap-2">
          {found.map(([id, name]) => (
            <li key={id}>
              <button type="button" aria-label={`Try colours from ${name}`} title={`Colours from ${name}`} onClick={() => void read(id)} className="block cursor-pointer rounded-lg border-2 border-border outline-none hover:border-input focus-visible:ring-3 focus-visible:ring-ring/60">
                {/* eslint-disable-next-line @next/next/no-img-element -- private, not for the image optimiser */}
                <img src={`${photoUrl(id)}?w=480`} alt="" width={52} height={52} className="size-13 rounded-md bg-muted object-cover" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {failed ? <p role="alert" className="mt-2 text-sm text-destructive">This picture could not be read. Check your connection, then try again.</p> : null}
    </div>
  );
}
