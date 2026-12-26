"use client";

import { useDeferredValue, useMemo, useState } from "react";
import type { Art } from "@/components/landing-art";
import { LazyArt } from "@/components/lazy-art";
import type { Content, Template } from "@/lib/posters/content";
import type { Design } from "@/lib/qr/design";

export type ShowStyle = { name: string; design: Design; dots: string; corner: string };
export type ShowTemplate = { id: Template; name: string; size: string; ratio: number; content: Content };

const option =
  "flex min-h-12 cursor-pointer items-center gap-2.5 rounded-lg border bg-card font-semibold transition-colors duration-150 hover:border-input has-checked:border-primary has-checked:bg-trail-tint has-focus-visible:ring-3 has-focus-visible:ring-ring/60";

function Sample({ design: { color, cornerColor, background }, dots, corner }: ShowStyle) {
  return (
    <svg viewBox="0 0 16 9" aria-hidden="true" className="h-7 w-12 shrink-0 rounded-[4px] border border-black/10">
      <path fill={background ?? "#ffffff"} d="M0 0h16v9H0z" />
      <path transform="translate(1 1)" fill={cornerColor ?? color} fillRule="evenodd" d={corner} />
      <path transform="translate(9 1.5) scale(1.35)" fill={color} fillRule="evenodd" d={dots} />
    </svg>
  );
}

/** Styles and templates of the studio, drawn live by the studio's own code. */
export function QrShowcase({ styles, templates, target, host }: { styles: ShowStyle[]; templates: ShowTemplate[]; target: string; host: string }) {
  const [style, setStyle] = useState(1);
  const [place, setPlace] = useState<Template | "code">("poster");
  const { name, design } = styles[style];
  const template = templates.find(({ id }) => id === place);
  const chosen = useMemo<{ art: Art; ratio: number }>(
    () =>
      template
        ? {
            ratio: template.ratio,
            art: { kind: "poster", template: template.id, content: { ...template.content, code: design }, label: `${template.name} with a QR code in the style ${name}` },
          }
        : { ratio: 1, art: { kind: "code", design, label: `QR code in the style ${name}` } },
    [template, design, name],
  );
  // The button reacts first, then the picture is drawn.
  const { art, ratio } = useDeferredValue(chosen);

  return (
    <div className="mt-10 grid gap-8 lg:mt-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-14">
      <div className="contours grid h-[26rem] place-items-center rounded-2xl bg-sign p-6 [--stage:23rem] sm:h-[36rem] sm:[--stage:32rem] lg:order-2">
        <div style={{ width: `min(100%, calc(var(--stage) * ${ratio}))` }} className={art.kind === "poster" ? undefined : "p-8 sm:p-14"}>
          <LazyArt art={art} target={target} ratio={ratio} />
        </div>
      </div>

      <div className="space-y-8 lg:self-center">
        <fieldset>
          <legend className="text-lg font-bold">Style of the code</legend>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {styles.map((item, index) => (
              <label key={item.name} className={`${option} px-2.5`}>
                <input type="radio" name="style" checked={index === style} onChange={() => setStyle(index)} className="sr-only" />
                <Sample {...item} />
                <span className="pt-[0.2em]">{item.name}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="text-lg font-bold">Where it goes</legend>
          <div className="mt-3 flex flex-wrap gap-2">
            {[{ id: "code" as const, name: "Only the code" }, ...templates].map(({ id, name }) => (
              <label key={id} className={`${option} px-4`}>
                <input type="radio" name="place" checked={place === id} onChange={() => setPlace(id)} className="sr-only" />
                <span className="pt-[0.2em]">{name}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <p className="max-w-[46ch] text-pretty text-muted-foreground">
          {template ? `${template.size}. ` : ""}These are real codes. Scan one, and it opens {host}. In the studio you also
          choose your own colours, words and logo.
        </p>
      </div>
    </div>
  );
}
