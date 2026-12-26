import { paintLine } from "@/lib/posters/paint";
import { BLEED, type Item, type Measure, type Scene } from "@/lib/posters/scene";
import type { Drawing } from "@/lib/qr/draw";
import type { Context } from "@/lib/qr/paint";
import { codeOperators, n, pictureOf, POINTS_PER_MM, rgb, toPdfPath, writePdf, type Picture, type Pixels } from "@/lib/qr/pdf";
import { MARGIN } from "@/lib/qr/draw";

type Sheet = { context: Context; width: number; height: number };
type Text = Extract<Item, { kind: "text" }>;

/** Room around a line for accents, tails and slanted letters, as shares of its size. */
const ABOVE = 1.25;
const BELOW = 0.55;
const ASIDE = 0.15;
/** Sharp enough for print, without making a huge file of a large heading. */
const PER_MM = 600 / 25.4;
const MOST_PIXELS = 4_000_000;

/**
 * The page with codes and shapes as sharp outlines. Text is drawn by the
 * browser and placed as a fine picture: that way every script the browser can
 * write also prints, and no font has to be put into the file.
 */
export async function posterPdf({
  scene,
  drawing,
  logo,
  family,
  measure,
  bleed,
  makeSheet,
}: {
  scene: Scene;
  drawing: Drawing;
  logo: Pixels | null;
  family: string;
  measure: Measure;
  /** Adds the extra colour around the page. */
  bleed: boolean;
  makeSheet: (width: number, height: number) => Sheet;
}): Promise<Uint8Array<ArrayBuffer>> {
  const extra = bleed && scene.bleeds ? BLEED : 0;
  const pictures: Picture[] = [];
  const known = new Map<string, { name: string; width: number }>();

  const picture = ({ text, size, weight, fill }: Text) => {
    const key = JSON.stringify([text, size, weight, fill]);
    let entry = known.get(key);
    if (!entry) {
      const width = (measure(text, weight) + 2 * ASIDE) * size;
      const height = (ABOVE + BELOW) * size;
      const scale = Math.min(PER_MM, Math.sqrt(MOST_PIXELS / (width * height)), 8000 / width);
      const { context, ...pixels } = makeSheet(Math.ceil(width * scale), Math.ceil(height * scale));
      context.scale(scale, scale);
      context.translate(ASIDE * size, ABOVE * size);
      paintLine(context, text, size, weight, "left", family);
      const { data } = context.getImageData(0, 0, pixels.width, pixels.height);
      const alpha = new Uint8Array(pixels.width * pixels.height);
      for (let i = 0; i < alpha.length; i++) alpha[i] = data[i * 4 + 3];
      const color = new Uint8Array([1, 3, 5].map((at) => parseInt(fill.slice(at, at + 2), 16)));
      entry = { name: `T${known.size}`, width };
      known.set(key, entry);
      pictures.push({ name: entry.name, colors: { width: 1, height: 1, bytes: color }, alpha: { ...pixels, bytes: alpha } });
    }
    return entry;
  };
  const place = (name: string, x: number, y: number, width: number, height: number) =>
    `q ${n(width)} 0 0 ${n(-height)} ${n(x)} ${n(y + height)} cm /${name} Do Q`;

  const code = codeOperators(drawing);
  const operators = (item: Item): string => {
    if (item.kind === "path") return `${rgb(item.fill)} rg\n${toPdfPath(item.d)}f*`;
    if (item.kind === "logo") return logo ? place("Logo", item.x, item.y, item.width, item.height) : "";
    if (item.kind === "code") {
      const unit = item.side / drawing.size;
      return `q ${n(unit)} 0 0 ${n(unit)} ${n(item.x + MARGIN * unit)} ${n(item.y + MARGIN * unit)} cm\n${code}\nQ`;
    }
    const { name, width } = picture(item);
    const left = item.align === "left" ? item.x : item.x - width / 2 + ASIDE * item.size;
    return place(name, left - ASIDE * item.size, item.y - ABOVE * item.size, width, (ABOVE + BELOW) * item.size);
  };

  const s = POINTS_PER_MM;
  const content = [
    // PDF counts from the bottom, so the page is flipped once.
    `q ${n(s)} 0 0 ${n(-s)} ${n(extra * s)} ${n((scene.height + extra) * s)} cm`,
    ...scene.layers.map(({ at, items }) => `q ${at.map(n).join(" ")} cm\n${items.map(operators).join("\n")}\nQ`),
    "Q",
  ].join("\n");
  if (logo) pictures.push(pictureOf("Logo", logo));

  return writePdf({
    title: "Design",
    width: scene.width * s,
    height: scene.height * s,
    bleed: extra * s,
    content,
    drawing,
    pictures,
  });
}
