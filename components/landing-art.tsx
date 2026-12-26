"use client";

import { PosterPicture, usePoster } from "@/components/poster-view";
import type { Content, Template } from "@/lib/posters/content";
import type { Design } from "@/lib/qr/design";
import { drawQr } from "@/lib/qr/draw";
import { toSvg } from "@/lib/qr/svg";

export type Art =
  | { kind: "code"; design: Design; label: string }
  | { kind: "poster"; template: Template; content: Content; label: string };

function Poster({ art, target, ratio }: { art: Extract<Art, { kind: "poster" }>; target: string; ratio: number }) {
  const poster = usePoster(art.template, art.content, target, null);
  // The other side of a table stand is printed upside down above the fold, which only makes sense on paper.
  const folded = art.template === "table";
  return (
    <PosterPicture
      poster={poster}
      ratio={folded ? ratio / 2 : ratio}
      label={art.label}
      pixels={ratio > 1 ? 1000 : 720}
      className={folded ? "block w-full -translate-y-1/2" : "block w-full"}
    />
  );
}

/** The same drawing code as the studio. Loaded by LazyArt only when it is about to be seen. */
export default function LandingArt({ art, target, ratio }: { art: Art; target: string; ratio: number }) {
  if (art.kind === "poster") return <Poster art={art} target={target} ratio={ratio} />;
  return (
    <div
      role="img"
      aria-label={art.label}
      className="[&>svg]:block [&>svg]:size-full"
      dangerouslySetInnerHTML={{ __html: toSvg(drawQr(target, art.design), null) }}
    />
  );
}
