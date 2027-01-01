"use client";

import { useDeferredValue, useMemo, useState } from "react";
import type { Art } from "@/components/landing-art";
import { LazyArt } from "@/components/lazy-art";
import type { Content, Template } from "@/lib/posters/content";
import type { Design } from "@/lib/qr/design";

export type ShowStyle = { name: string; design: Design; dots: string; corner: string };
export type ShowTemplate = { id: Template; name: string; size: string; ratio: number; content: Content };

function Sample({ design: { color, cornerColor, background }, dots, corner }: ShowStyle) {
  return (
    <svg viewBox="0 0 16 9" aria-hidden="true" className="h-5 w-9 shrink-0 rounded-[4px] border border-black/10">
      <path fill={background ?? "#ffffff"} d="M0 0h16v9H0z" />
      <path transform="translate(1 1)" fill={cornerColor ?? color} fillRule="evenodd" d={corner} />
      <path transform="translate(9 1.5) scale(1.35)" fill={color} fillRule="evenodd" d={dots} />
    </svg>
  );
}

const chip =
  "relative flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-transparent bg-background font-medium transition-colors duration-150 hover:border-input has-checked:border-trail has-checked:text-trail has-focus-visible:ring-3 has-focus-visible:ring-ring/60";

/** Styles and templates of the studio, drawn live by the studio's own code. */
export function QrShowcase({ styles, templates, target }: { styles: ShowStyle[]; templates: ShowTemplate[]; target: string }) {
  const [style, setStyle] = useState(1);
  const [place, setPlace] = useState<Template>(templates[0].id);
  const { name, design } = styles[style];
  const template = templates.find(({ id }) => id === place) ?? templates[0];
  const chosen = useMemo<{ art: Art; ratio: number }>(
    () => ({
      ratio: template.ratio,
      art: { kind: "poster", template: template.id, content: { ...template.content, code: design }, label: `${template.name} with a QR code in the style ${name}` },
    }),
    [template, design, name],
  );
  // The button reacts first, then the picture is drawn.
  const { art, ratio } = useDeferredValue(chosen);

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] lg:gap-16">
      <div className="grid h-[28rem] place-items-center [--stage:27rem] sm:h-[38rem] sm:[--stage:37rem]">
        <div style={{ width: `min(100%, calc(var(--stage) * ${ratio}))` }}>
          <LazyArt art={art} target={target} ratio={ratio} />
        </div>
      </div>
      <div className="space-y-7 lg:self-center">
        <fieldset>
          <legend className="text-lg font-semibold">Design</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {templates.map(({ id, name }) => (
              <label key={id} className={`${chip} px-4.5`}>
                <input type="radio" name="place" checked={place === id} onChange={() => setPlace(id)} className="sr-only" />
                {name}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="text-lg font-semibold">Style of the code</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {styles.map((item, index) => (
              <label key={item.name} className={`${chip} pr-4 pl-3`}>
                <input type="radio" name="style" checked={index === style} onChange={() => setStyle(index)} className="sr-only" />
                <Sample {...item} />
                {item.name}
              </label>
            ))}
          </div>
        </fieldset>
      </div>
    </div>
  );
}
