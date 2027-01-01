"use client";

import { ArrowDown, ArrowUp, ImagePlus, Link2, Trash2, Unlink } from "lucide-react";
import { useId, useState } from "react";
import { FocusField } from "@/components/bio-focus";
import { newId, Options, photoUrl, type Links } from "@/components/bio-parts";
import { sendPicture } from "@/components/bio-photo";
import { Field } from "@/components/field";
import { leadsTo } from "@/components/link-actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { GALLERY_MAX, GALLERY_MIN, galleryShapes, MIDDLE, NOTE_MAX, type Card, type GalleryPicture } from "@/lib/bio/design";
import { ITEM_TITLE_MAX } from "@/lib/bio/limits";
import { moved } from "@/lib/bio/order";
import { IMAGE_ACCEPT } from "@/lib/images/limits";
import { cn } from "cn";

type Gallery = Extract<Card, { kind: "gallery" }>;

/** The pictures of a gallery: add several at once, order them, and give each a title and a link. */
export function GalleryFields({ card, links, start, onChange, onAppend, onPause, onPickLink }: {
  card: Gallery;
  links: Links;
  /** The picture to show at first, after its link was chosen in another window. */
  start: string | null;
  onChange: (to: Card, group?: string) => void;
  /** Adds to the gallery as it is by then, because sending takes a while. */
  onAppend: (picture: GalleryPicture) => void;
  onPause: () => void;
  onPickLink: (picture: string) => void;
}) {
  const id = useId();
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [chosen, setChosen] = useState(start);
  const { pictures } = card;
  const room = GALLERY_MAX - pictures.length;

  const add = async (files: File[]) => {
    if (files.length === 0 || busy) return;
    const problems = files.length > room ? [`A gallery holds up to ${GALLERY_MAX} pictures, so ${files.length - room} ${files.length - room === 1 ? "was" : "were"} left out.`] : [];
    const taken = files.slice(0, room);
    setErrors([]);
    for (const [at, file] of taken.entries()) {
      setBusy(taken.length === 1 ? "Sending…" : `Sending ${at + 1} of ${taken.length}…`);
      const reply = await sendPicture(file, "card");
      if (reply.id) onAppend({ id: newId(), image: reply.id, alt: "", caption: "", linkId: null, ...MIDDLE });
      else if (reply.message) problems.push(taken.length === 1 ? reply.message : `${file.name}: ${reply.message}`);
    }
    setErrors(problems);
    setBusy(null);
  };
  const set = (picture: GalleryPicture, group?: string) => onChange({ ...card, pictures: pictures.map((one) => (one.id === picture.id ? picture : one)) }, group && `${card.id} ${picture.id} ${group}`);

  return (
    <div className="space-y-5">
      <div>
        <p className="font-semibold">Pictures</p>
        <p className="mt-1 text-sm text-pretty text-muted-foreground">{GALLERY_MIN} to {GALLERY_MAX}. Visitors swipe through them. Press one to give it a title and a link.</p>
        {pictures.length > 0 ? (
          <ol className="mt-3 flex flex-wrap gap-2">
            {pictures.map((one, at) => (
              <li key={one.id}>
                <button
                  type="button"
                  aria-expanded={chosen === one.id}
                  aria-label={`Picture ${at + 1} of ${pictures.length}${one.caption || one.alt ? `, ${one.caption || one.alt}` : ""}`}
                  onClick={() => setChosen(chosen === one.id ? null : one.id)}
                  className={cn("relative block cursor-pointer rounded-lg border-2 border-border outline-none hover:border-input focus-visible:ring-3 focus-visible:ring-ring/60", chosen === one.id && "border-trail hover:border-trail")}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- private, not for the image optimiser */}
                  <img src={`${photoUrl(one.image)}?w=480`} alt="" width={60} height={60} className="size-15 rounded-md bg-muted object-cover" />
                  {one.linkId ? <span aria-hidden="true" className="absolute right-0.5 bottom-0.5 grid size-5 place-items-center rounded-full bg-foreground text-background"><Link2 className="size-3" /></span> : null}
                </button>
              </li>
            ))}
          </ol>
        ) : null}
        {room > 0 ? (
          <label className={cn(buttonVariants({ variant: "outline" }), "relative mt-3 cursor-pointer has-focus-visible:ring-3 has-focus-visible:ring-ring/60")}>
            <input
              type="file"
              multiple
              accept={IMAGE_ACCEPT}
              disabled={busy !== null}
              aria-describedby={`${id}-hint`}
              onChange={(event) => {
                void add([...(event.target.files ?? [])]);
                event.target.value = "";
              }}
              className="sr-only"
            />
            <ImagePlus aria-hidden="true" />
            {busy ?? "Add pictures"}
          </label>
        ) : null}
        <div id={`${id}-hint`} role={errors.length > 0 ? "alert" : undefined} className={cn("mt-2 text-sm text-pretty", errors.length > 0 ? "text-destructive" : "text-muted-foreground")}>
          {errors.length > 0 ? errors.map((error) => <p key={error} className="break-words">{error}</p>) : "JPG, PNG or WebP. You can choose several at once."}
        </div>
      </div>
      {pictures.map((one, at) => {
        if (one.id !== chosen) return null;
        const link = one.linkId ? links[one.linkId] : undefined;
        const move = (by: -1 | 1) => at + by in pictures && onChange({ ...card, pictures: moved(pictures, at, at + by) });
        return (
          <section key={one.id} aria-label={`Picture ${at + 1}`} className="space-y-4 rounded-xl border p-3">
            <Field name="picture-title" label="Title (optional)" autoComplete="off" dir="auto" maxLength={ITEM_TITLE_MAX} value={one.caption} onBlur={onPause} onChange={(event) => set({ ...one, caption: event.target.value }, "caption")} />
            <div>
              <p className="font-semibold">Link (optional)</p>
              {link ? <p className="mt-1 text-sm break-words text-muted-foreground">{link.code} leads to {leadsTo(link)}.</p> : null}
              <div className="mt-2 flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => onPickLink(one.id)}><Link2 aria-hidden="true" /> {one.linkId ? "Change link" : "Add a link"}</Button>
                {one.linkId ? <Button variant="ghost" onClick={() => set({ ...one, linkId: null })}><Unlink aria-hidden="true" /> Remove link</Button> : null}
              </div>
            </div>
            <FocusField picture={one.image} x={one.x} y={one.y} onPause={onPause} onChange={(focus) => set({ ...one, ...focus }, "focus")} />
            <Field name="picture-alt" label="What it shows" autoComplete="off" dir="auto" maxLength={NOTE_MAX} value={one.alt} hint="Read aloud to people who cannot see it." onBlur={onPause} onChange={(event) => set({ ...one, alt: event.target.value }, "alt")} />
            <div className="-mx-2 flex flex-wrap border-t pt-2">
              <Button variant="ghost" aria-disabled={at === 0} onClick={() => move(-1)} className="px-3 aria-disabled:opacity-40"><ArrowUp aria-hidden="true" /> Move earlier</Button>
              <Button variant="ghost" aria-disabled={at === pictures.length - 1} onClick={() => move(1)} className="px-3 aria-disabled:opacity-40"><ArrowDown aria-hidden="true" /> Move later</Button>
              <Button variant="ghost" onClick={() => onChange({ ...card, pictures: pictures.filter(({ id: other }) => other !== one.id) })} className="px-3 text-destructive"><Trash2 aria-hidden="true" /> Remove picture</Button>
            </div>
          </section>
        );
      })}
      <Options label="Shape" options={galleryShapes} value={card.shape} onChange={(shape) => onChange({ ...card, shape })} />
    </div>
  );
}
