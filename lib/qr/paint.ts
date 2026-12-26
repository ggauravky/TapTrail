import { MARGIN, type Drawing } from "@/lib/qr/draw";

export type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** Draws the code on a square canvas of `pixels` by `pixels`. */
export function fillWithQr(context: Context, drawing: Drawing, logo: CanvasImageSource | null, pixels: number) {
  context.clearRect(0, 0, pixels, pixels);
  if (drawing.background) {
    context.fillStyle = drawing.background;
    context.fillRect(0, 0, pixels, pixels);
  }
  context.save();
  context.scale(pixels / drawing.size, pixels / drawing.size);
  paintQr(context, drawing, logo);
  context.restore();
}

/** Draws the code without its background, one module as one unit. */
export function paintQr(context: Context, { shapes, logo: area }: Drawing, logo: CanvasImageSource | null) {
  context.save();
  context.translate(MARGIN, MARGIN);
  for (const { d, paint } of shapes) {
    if (typeof paint === "string") {
      context.fillStyle = paint;
    } else {
      const gradient =
        "line" in paint
          ? context.createLinearGradient(...paint.line)
          : context.createRadialGradient(paint.circle[0], paint.circle[1], 0, ...paint.circle);
      gradient.addColorStop(0, paint.from[0]);
      gradient.addColorStop(1, paint.from[1]);
      context.fillStyle = gradient;
    }
    context.fill(new Path2D(d), "evenodd");
  }
  if (logo && area) {
    context.imageSmoothingQuality = "high";
    context.drawImage(logo, area.x, area.y, area.width, area.height);
  }
  context.restore();
}
