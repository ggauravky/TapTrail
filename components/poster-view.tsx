"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { codeDesign, type Content, type Template } from "@/lib/posters/content";
import { measureWith, paintScene } from "@/lib/posters/paint";
import { codeSquare, makeScene, type Measure, type Scene } from "@/lib/posters/scene";
import { drawQr, type Drawing } from "@/lib/qr/draw";
import type { Logo } from "@/lib/qr/logo";

let ready: Promise<Lettering> | undefined;
export type Lettering = { family: string; measure: Measure };

/** Text can be measured only once the letters of the page are there. */
function lettering(): Promise<Lettering> {
  ready ??= (async () => {
    const { fontFamily: family } = getComputedStyle(document.body);
    // Without the font, the browser draws with the next one in the list.
    await Promise.all([400, 800].map((weight) => document.fonts.load(`${weight} 20px ${family}`))).catch(() => undefined);
    return { family, measure: measureWith(document.createElement("canvas").getContext("2d")!, family) };
  })();
  return ready;
}

export function useLettering() {
  const [letters, setLetters] = useState<Lettering | null>(null);
  useEffect(() => {
    let current = true;
    void lettering().then((loaded) => current && setLetters(loaded));
    return () => {
      current = false;
    };
  }, []);
  return letters;
}

export type Poster = { scene: Scene; drawing: Drawing; logo: Logo | null; letters: Lettering };

/** `target` is the address inside the code. */
export function makePoster(template: Template, content: Content, target: string, logo: Logo | null, letters: Lettering): Poster {
  const design = codeDesign(content);
  const drawing = drawQr(target, design);
  const shape = logo && logo.width / logo.height;
  return { drawing, logo, letters, scene: makeScene(template, content, design.background ?? "#ffffff", shape, letters.measure) };
}

type Area = { x: number; y: number; width: number; height: number };

export function paintPoster(context: CanvasRenderingContext2D, { scene, drawing, logo, letters }: Poster, area: Area, width: number) {
  const scale = width / area.width;
  context.save();
  context.scale(scale, scale);
  context.translate(-area.x, -area.y);
  paintScene(context, scene, { drawing, logo: logo?.image ?? null, family: letters.family });
  context.restore();
}

/** The code as it is on the finished page, with a little of what is around it. */
export function paintCode(context: CanvasRenderingContext2D, poster: Poster, side: number) {
  const code = codeSquare(poster.scene);
  const more = code.side * 0.04;
  const size = code.side + 2 * more;
  paintPoster(context, poster, { x: code.x - more, y: code.y - more, width: size, height: size }, side);
}

export function posterCanvas(poster: Poster, width: number): HTMLCanvasElement {
  const { width: across, height } = poster.scene;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = Math.round((width * height) / across);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("No canvas");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  paintPoster(context, poster, { x: 0, y: 0, width: across, height }, width);
  return canvas;
}

/** Draws a design. Its box keeps the right shape from the start, so nothing moves when the drawing appears. */
export function PosterPicture({
  poster,
  ratio,
  label,
  pixels,
  className,
}: {
  poster: Poster | null;
  /** Width divided by height. */
  ratio: number;
  label: string;
  /** How sharp it is, as the width of the drawing. */
  pixels: number;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = ref.current?.getContext("2d");
    if (!context || !poster) return;
    const { width, height } = poster.scene;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, context.canvas.width, context.canvas.height);
    paintPoster(context, poster, { x: 0, y: 0, width, height }, context.canvas.width);
  }, [poster]);
  return (
    <canvas
      ref={ref}
      // Without a label the picture only repeats the words beside it.
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
      width={pixels}
      height={Math.round(pixels / ratio)}
      style={{ aspectRatio: ratio }}
      className={className}
    />
  );
}

export function usePoster(template: Template, content: Content, target: string, logo: Logo | null): Poster | null {
  const letters = useLettering();
  return useMemo(
    () => letters && makePoster(template, content, target, logo, letters),
    [template, content, target, logo, letters],
  );
}
