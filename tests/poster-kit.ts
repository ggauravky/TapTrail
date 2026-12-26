import { createCanvas, Path2D, type Canvas } from "@napi-rs/canvas";
import { codeDesign, templates, type Content, type Template } from "@/lib/posters/content";
import { measureWith, paintScene } from "@/lib/posters/paint";
import { posterPdf } from "@/lib/posters/pdf";
import { codeSquare, makeScene, type Scene } from "@/lib/posters/scene";
import { drawQr } from "@/lib/qr/draw";
import type { Context } from "@/lib/qr/paint";

globalThis.Path2D ??= Path2D as never;

export const FAMILY = "sans-serif";
/** The longest name and the longest tag a design can have. */
export const LONGEST = `https://usetaptrail.vercel.app/${"n".repeat(50)}?via=qr-${"t".repeat(27)}`;
export const measure = measureWith(createCanvas(8, 8).getContext("2d") as never, FAMILY);

/** Dark and wide: a hard case for every place a logo can go. */
export function makeLogo(width = 240, height = 120): Canvas {
  const canvas = createCanvas(width, height);
  const context = canvas.getContext("2d");
  context.fillStyle = "#111111";
  context.fillRect(0, 0, width, height);
  context.fillStyle = "#f2b705";
  context.fillRect(width / 4, height / 4, width / 2, height / 2);
  return canvas;
}

export function build(template: Template, content: Content = templates[template].sample, target = LONGEST, logo: Canvas | null = null) {
  const design = codeDesign(content);
  const drawing = drawQr(target, design);
  const scene = makeScene(template, content, design.background ?? "#ffffff", logo && logo.width / logo.height, measure);
  return { scene, drawing, logo };
}
type Built = ReturnType<typeof build>;

/** `area` is the part of the page to draw. */
export function render({ scene, drawing, logo }: Built, area: { x: number; y: number; width: number; height: number }, width: number): Canvas {
  const scale = width / area.width;
  const canvas = createCanvas(width, Math.round(area.height * scale));
  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.scale(scale, scale);
  context.translate(-area.x, -area.y);
  paintScene(context as unknown as Context, scene, { drawing, logo: logo as never, family: FAMILY });
  return canvas;
}

export const whole = ({ width, height }: Scene) => ({ x: 0, y: 0, width, height });
/** The code with a little of what is around it, as a camera sees it. */
export function aroundCode(scene: Scene) {
  const { x, y, side } = codeSquare(scene);
  const more = side * 0.04;
  return { x: x - more, y: y - more, width: side + 2 * more, height: side + 2 * more };
}

export const pdf = ({ scene, drawing, logo }: Built, bleed = false) =>
  posterPdf({
    scene,
    drawing,
    logo: logo && { width: logo.width, height: logo.height, data: logo.getContext("2d").getImageData(0, 0, logo.width, logo.height).data },
    family: FAMILY,
    measure,
    bleed,
    makeSheet: (width, height) => ({ context: createCanvas(width, height).getContext("2d") as unknown as Context, width, height }),
  });
