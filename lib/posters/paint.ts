import type { Measure, Scene } from "@/lib/posters/scene";
import type { Drawing } from "@/lib/qr/draw";
import { paintQr, type Context } from "@/lib/qr/paint";

/** Letters are drawn at one size and scaled, so they measure the same everywhere. */
const EM = 100;
const fontOf = (weight: number, family: string) => `${weight} ${EM}px ${family}`;

export type Look = { drawing: Drawing; logo: CanvasImageSource | null; family: string };

export const measureWith =
  (context: Context, family: string): Measure =>
  (text, weight) => {
    context.font = fontOf(weight, family);
    return context.measureText(text).width / EM;
  };

/** One line of text at `size`, standing on the current origin. */
export function paintLine(context: Context, text: string, size: number, weight: number, align: "left" | "center", family: string) {
  context.save();
  context.scale(size / EM, size / EM);
  context.font = fontOf(weight, family);
  context.textAlign = align;
  context.textBaseline = "alphabetic";
  context.fillText(text, 0, 0);
  context.restore();
}

/** Draws the scene with its current transform: one unit of the scene is one unit of the canvas. */
export function paintScene(context: Context, { layers }: Scene, { drawing, logo, family }: Look) {
  for (const { at, items } of layers) {
    context.save();
    context.transform(...at);
    for (const item of items) {
      context.save();
      if (item.kind === "path") {
        context.fillStyle = item.fill;
        context.fill(new Path2D(item.d), "evenodd");
      } else if (item.kind === "text") {
        context.fillStyle = item.fill;
        context.translate(item.x, item.y);
        paintLine(context, item.text, item.size, item.weight, item.align, family);
      } else if (item.kind === "code") {
        context.translate(item.x, item.y);
        context.scale(item.side / drawing.size, item.side / drawing.size);
        // The tile below it is the background.
        paintQr(context, drawing, null);
      } else if (logo) {
        context.imageSmoothingQuality = "high";
        context.drawImage(logo, item.x, item.y, item.width, item.height);
      }
      context.restore();
    }
    context.restore();
  }
}
