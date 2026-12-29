import { inkOn, mix, type Content, type Template } from "@/lib/posters/content";
import { box } from "@/lib/qr/draw";

/**
 * Places everything of a template on its page. The preview, PNG and PDF all
 * draw the same scene. Paths follow the rules of lib/qr/draw.ts.
 */

/** Millimetres for print, pixels for screens. */
type Unit = "mm" | "px";
export type Square = { x: number; y: number; side: number };
export type Item =
  | { kind: "path"; d: string; fill: string }
  /** One line. `y` is the line the letters stand on. */
  | { kind: "text"; text: string; x: number; y: number; size: number; weight: number; align: "left" | "center"; fill: string }
  | ({ kind: "code" } & Square)
  | { kind: "logo"; x: number; y: number; width: number; height: number };
export type Matrix = [a: number, b: number, c: number, d: number, e: number, f: number];

export type Scene = {
  width: number;
  height: number;
  unit: Unit;
  /** Colour reaches the edge, so a print shop needs some extra to cut off. */
  bleeds: boolean;
  /** The same items can appear more than once, moved or turned. */
  layers: { at: Matrix; items: Item[] }[];
  /** Some text is too long even in the smallest size, and was shortened. */
  cut: boolean;
};

/** Extra colour outside the page, in millimetres. */
export const BLEED = 3;

/** Width of one line at size 1. */
export type Measure = (text: string, weight: number) => number;

type Fit = { lines: string[]; size: number; cut: boolean };

const letters = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const split = (word: string) => Array.from(letters.segment(word), ({ segment }) => segment);
/** Scripts that are written without spaces can break after every sign. */
const DENSE = /[\u3040-\u30ff\u3400-\u9fff]/;

/** Breaks text into lines, or returns null when a word is wider than a line and may not be broken. */
function wrap(text: string, width: number, measure: (text: string) => number, breakWords: boolean): string[] | null {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (measure(next) <= width) {
        line = next;
        continue;
      }
      if (measure(word) <= width) {
        lines.push(line);
        line = word;
        continue;
      }
      if (!breakWords && !DENSE.test(word)) return null;
      if (line) line += " ";
      for (const letter of split(word)) {
        if (line && measure(line + letter) > width) {
          lines.push(line.trimEnd());
          line = "";
        }
        line += letter;
      }
    }
    lines.push(line);
  }
  return lines;
}

export type Room = { width: number; height: number; max: number; min: number; weight: number; leading: number; balance?: boolean };

/** The largest size at which the text fits. In the smallest size, what is left over is cut off. */
export function fitText(text: string, { width, height, max, min, weight, leading, balance }: Room, measure: Measure): Fit {
  const known = new Map<string, number>();
  const wide = (part: string) => {
    let value = known.get(part);
    if (value === undefined) known.set(part, (value = measure(part, weight)));
    return value;
  };
  for (let size = max; size >= min; size *= 0.96) {
    const lines = wrap(text, width / size, wide, false);
    if (!lines || lines.length * size * leading > height) continue;
    if (balance && lines.length > 1) {
      // The narrowest width with as many lines leaves no single word at the end.
      let [low, high] = [width / size / 2, width / size];
      for (let step = 0; step < 7; step++) {
        const middle = (low + high) / 2;
        const count = wrap(text, middle, wide, false)?.length;
        if (count === lines.length) high = middle;
        else low = middle;
      }
      return { lines: wrap(text, high, wide, false) ?? lines, size, cut: false };
    }
    return { lines, size, cut: false };
  }
  const lines = wrap(text, width / min, wide, true) ?? [];
  const room = Math.max(1, Math.floor(height / (min * leading) + 0.001));
  if (lines.length <= room) return { lines, size: min, cut: false };
  const last = split(lines[room - 1]);
  while (last.length > 0 && wide(`${last.join("").trimEnd()}…`) > width / min) last.pop();
  return { lines: [...lines.slice(0, room - 1), `${last.join("").trimEnd()}…`], size: min, cut: true };
}

type Place = Omit<Room, "weight" | "leading" | "balance"> & {
  x: number;
  y: number;
  fill: string;
  weight?: number;
  leading?: number;
  align?: "left" | "center";
  /** Where the lines sit when they need less than the full height. */
  sit?: "top" | "middle" | "bottom";
};

const HEAVY = 800;

/** Collects the items of one layer. */
function sheet(measure: Measure, logoShape: number | null) {
  const items: Item[] = [];
  let cut = false;
  const path = (d: string, fill: string) => void items.push({ kind: "path", d, fill });

  /** Returns where the text ends. */
  const text = (value: string, place: Place): number => {
    if (!value) return place.y;
    const { x, y, width, height, fill, weight = HEAVY, leading = 1.12, align = "left", sit = "top" } = place;
    const fit = fitText(value, { ...place, weight, leading, balance: weight === HEAVY || align === "center" }, measure);
    cut ||= fit.cut;
    const used = fit.lines.length * fit.size * leading;
    const top = y + (sit === "top" ? 0 : sit === "middle" ? (height - used) / 2 : height - used);
    fit.lines.forEach((line, index) => {
      if (!line) return;
      // Capitals are about 0.72 high, so this centres them in their line.
      const base = top + fit.size * (leading * (index + 0.5) + 0.36);
      items.push({ kind: "text", text: line, x: align === "left" ? x : x + width / 2, y: base, size: fit.size, weight, align, fill });
    });
    return top + used;
  };

  /** Returns the height that was used, 0 without a logo. */
  const logo = (x: number, y: number, width: number, height: number, align: "left" | "center" = "left", tile = false): number => {
    if (!logoShape) return 0;
    // On a strong colour the logo gets a white tile, because its own colours are not known.
    const pad = tile ? height * 0.14 : 0;
    const [w, h] = [width - 2 * pad, height - 2 * pad];
    const [lw, lh] = logoShape > w / h ? [w, w / logoShape] : [h * logoShape, h];
    const left = align === "left" ? x : x + (width - lw) / 2 - pad;
    if (tile) path(box(left, y, lw + 2 * pad, lh + 2 * pad, height * 0.16), "#ffffff");
    items.push({ kind: "logo", x: left + pad, y: y + pad, width: lw, height: lh });
    return lh + 2 * pad;
  };

  const code = (x: number, y: number, side: number, tile: string) => {
    path(box(x, y, side, side, side * 0.05), tile);
    items.push({ kind: "code", x, y, side });
  };
  return { items, path, text, logo, code, wasCut: () => cut };
}
type Sheet = ReturnType<typeof sheet>;

const disc = (x: number, y: number, r: number) => box(x - r, y - r, 2 * r, 2 * r, r);
const STAY: Matrix = [1, 0, 0, 1, 0, 0];

type Draw = (sheet: Sheet, content: Content, tile: string) => void;
type Page = Pick<Scene, "width" | "height" | "unit" | "bleeds"> & { draw: Draw; at?: Matrix[] };

const pages: Record<Template, Page> = {
  /** A trail comes in from the edge and leads to the code. */
  poster: {
    width: 297,
    height: 420,
    unit: "mm",
    bleeds: true,
    draw({ path, text, logo, code }, { heading, text: details, action, main, accent, paper }, tile) {
      const ink = inkOn(main, paper);
      path(box(-BLEED, -BLEED, 297 + 2 * BLEED, 420 + 2 * BLEED, 0), main);
      const end = text(heading, { x: 22, y: 24, width: 253, height: 178, max: 66, min: 20, fill: ink, leading: 1.04 });
      text(details, { x: 22, y: end + 10, width: 253, height: 274 - end - 10, max: 13, min: 6.5, weight: 500, leading: 1.35, fill: ink });

      const t = 6;
      const [top, middle, bend, r] = [286, 347, 158, 14];
      const [o, i] = [r + t / 2, r - t / 2];
      const k = 0.5523;
      path(box(-BLEED, top - t / 2, bend - r + BLEED + 0.1, t, 0), accent);
      // Two quarter turns: down, then right.
      const [x1, y1] = [bend - r, top + r];
      path(
        `M${x1} ${y1 - o}C${x1 + o * k} ${y1 - o} ${x1 + o} ${y1 - o * k} ${x1 + o} ${y1}L${x1 + i} ${y1}C${x1 + i} ${y1 - i * k} ${x1 + i * k} ${y1 - i} ${x1} ${y1 - i}Z`,
        accent,
      );
      path(box(bend - t / 2, y1 - 0.1, t, middle - r - y1 + 0.2, 0), accent);
      const [x2, y2] = [bend + r, middle - r];
      path(
        `M${x2 - o} ${y2}C${x2 - o} ${y2 + o * k} ${x2 - o * k} ${y2 + o} ${x2} ${y2 + o}L${x2} ${y2 + i}C${x2 - i * k} ${y2 + i} ${x2 - i} ${y2 + i * k} ${x2 - i} ${y2}Z`,
        accent,
      );
      path(box(x2 - 0.1, middle - t / 2, 8, t, 0), accent);

      code(177, 298, 98, tile);
      const mark = logo(22, 366, 118, 30, "left", true);
      text(action, { x: 22, y: 300, width: 122, height: mark ? 58 : 96, max: 21, min: 9, fill: ink, sit: mark ? "top" : "bottom" });
    },
  },

  /** Rings spread out from the code, like a tap on water. */
  post: {
    width: 1080,
    height: 1350,
    unit: "px",
    bleeds: false,
    draw({ path, text, logo, code }, { heading, text: details, action, main, accent, paper }, tile) {
      path(box(0, 0, 1080, 1350, 0), paper);
      path(disc(540, 985, 520), mix(paper, accent, 0.35));
      path(disc(540, 985, 424), accent);
      path(disc(540, 985, 334), main);
      const mark = logo(72, 60, 420, 76);
      const top = mark ? 60 + mark + 20 : 64;
      const end = text(heading, {
        x: 72, y: top, width: 936, height: 312 - top, max: 128, min: 46, fill: inkOn(paper, main), leading: 1.04,
      });
      text(details, {
        x: 72, y: end + 14, width: 936, height: 455 - end - 14, max: 42, min: 23, weight: 500, leading: 1.28, fill: inkOn(paper, "#262626"),
      });
      code(350, 738, 380, tile);
      text(action, { x: 345, y: 1130, width: 390, height: 112, max: 50, min: 27, align: "center", sit: "middle", fill: inkOn(main, paper) });
    },
  },

  /** An archway. The top and bottom stay free, because Instagram puts its buttons there. */
  story: {
    width: 1080,
    height: 1920,
    unit: "px",
    bleeds: false,
    draw({ path, text, logo, code }, { heading, text: details, action, main, accent, paper }, tile) {
      const ink = inkOn(main, paper);
      const arch = (inset: number) => box(130 + inset, 750 + inset, 820 - 2 * inset, 1200, [410 - inset, 410 - inset, 0, 0]);
      path(box(0, 0, 1080, 1920, 0), main);
      path(arch(0), accent);
      path(arch(44), paper);
      const mark = logo(290, 262, 500, 96, "center", true);
      const top = mark ? 262 + mark + 22 : 262;
      const end = text(heading, {
        x: 90, y: top, width: 900, height: 548 - top, max: 150, min: 56, fill: ink, align: "center", leading: 1.04,
      });
      text(details, {
        x: 120, y: end + 18, width: 840, height: 722 - end - 18, max: 46, min: 27, weight: 500, leading: 1.28, align: "center", fill: ink,
      });
      code(300, 950, 480, tile);
      text(action, { x: 210, y: 1450, width: 660, height: 130, max: 70, min: 38, align: "center", sit: "middle", fill: inkOn(paper, main) });
    },
  },

  /** Folded in the middle, it stands like a tent and reads the right way up from both sides. */
  table: {
    width: 105,
    height: 296,
    unit: "mm",
    bleeds: true,
    at: [
      [1, 0, 0, 1, 0, 148],
      [-1, 0, 0, -1, 105, 148],
    ],
    draw({ path, text, logo, code }, { heading, text: details, action, main, accent, paper }, tile) {
      path(box(-BLEED, 0, 105 + 2 * BLEED, 148 + BLEED, 0), paper);
      // The awning of a café. One stripe on each side is cut off.
      for (let i = -1; i < 8; i++) {
        // Both sides overlap a little, so no hairline shows along the fold.
        path(box(i * 15, -0.4, 15, 21.4, [0, 0, 7.5, 7.5]), i % 2 === 0 ? main : accent);
      }
      const mark = logo(27.5, 25, 50, 10, "center");
      const top = mark ? 25 + mark + 1.5 : 26;
      const end = text(heading, {
        x: 9, y: top, width: 87, height: 56 - top, max: 13, min: 5.4, align: "center", fill: inkOn(paper, main), leading: 1.06,
      });
      text(details, {
        x: 11, y: end + 2, width: 83, height: 76 - end - 2, max: 4.6, min: 2.6, weight: 500, leading: 1.3, align: "center", fill: inkOn(paper, "#262626"),
      });
      path(box(26, 77.5, 53, 53, 4), main);
      code(28.5, 80, 48, tile);
      text(action, { x: 11, y: 132, width: 83, height: 11, max: 7, min: 3, align: "center", sit: "middle", fill: inkOn(paper, main) });
    },
  },

  card: {
    width: 85,
    height: 55,
    unit: "mm",
    bleeds: true,
    draw({ path, text, logo, code }, { heading, text: details, action, main, accent, paper }, tile) {
      path(box(-BLEED, -BLEED, 85 + 2 * BLEED, 55 + 2 * BLEED, 0), paper);
      path(box(46.5, -BLEED, 38.5 + BLEED, 55 + 2 * BLEED, 0), accent);
      path(box(48, -BLEED, 37 + BLEED, 55 + 2 * BLEED, 0), main);
      const mark = logo(5, 5.5, 36, 9);
      const top = mark ? 5.5 + mark + 2.5 : 5;
      const end = text(heading, { x: 5, y: top, width: 38, height: 15, max: 7.6, min: 3, fill: inkOn(paper, main), leading: 1.06 });
      text(details, {
        x: 5, y: end + 1.5, width: 38, height: 50 - end - 1.5, max: 3, min: 2.05, weight: 500, leading: 1.28, sit: "bottom", fill: inkOn(paper, "#262626"),
      });
      code(51, 5, 30, tile);
      text(action, { x: 51, y: 37, width: 30, height: 13, max: 4.4, min: 2.3, align: "center", sit: "middle", fill: inkOn(main, paper) });
    },
  },

  /** A sun comes up behind the code. */
  flyer: {
    width: 148,
    height: 210,
    unit: "mm",
    bleeds: true,
    draw({ path, text, logo, code }, { heading, text: details, action, main, accent, paper }, tile) {
      path(box(-BLEED, -BLEED, 148 + 2 * BLEED, 210 + 2 * BLEED, 0), paper);
      path(disc(74, 212, 104), mix(paper, accent, 0.4));
      path(disc(74, 212, 97), accent);
      path(disc(74, 212, 89), main);
      const mark = logo(12, 12, 60, 13);
      const top = mark ? 12 + mark + 4 : 12;
      const end = text(heading, { x: 12, y: top, width: 124, height: 68 - top, max: 25, min: 8.5, fill: inkOn(paper, main), leading: 1.04 });
      text(details, {
        x: 12, y: end + 4, width: 124, height: 105 - end - 4, max: 6.2, min: 3.3, weight: 500, leading: 1.32, fill: inkOn(paper, "#262626"),
      });
      code(44, 132, 60, tile);
      text(action, { x: 14, y: 193, width: 120, height: 12, max: 8.5, min: 4, align: "center", sit: "middle", fill: inkOn(main, paper) });
    },
  },

  stickers: {
    width: 210,
    height: 297,
    unit: "mm",
    // The stickers keep away from the edge of the sheet.
    bleeds: false,
    at: Array.from({ length: 12 }, (_, i): Matrix => [1, 0, 0, 1, 7.5 + (i % 3) * 67.5, 6.6 + Math.floor(i / 3) * 72.6]),
    draw({ path, text, logo, code }, { heading, main, accent, paper }, tile) {
      path(box(0, 0, 60, 66, 9), accent);
      path(box(1.6, 1.6, 56.8, 62.8, 7.4), main);
      code(9, 5, 42, tile);
      const mark = logo(6, 49, 13, 12.5, "left", true);
      const left = mark ? 21 : 6;
      text(heading, {
        x: left, y: 48.5, width: 54 - left, height: 13.5, max: 6.4, min: 2.8,
        align: mark ? "left" : "center", sit: "middle", fill: inkOn(main, paper),
      });
    },
  },
};

/** `logo` is its width divided by its height, `tile` the colour behind the code. */
export function makeScene(template: Template, content: Content, tile: string, logo: number | null, measure: Measure): Scene {
  const { draw, at = [STAY], ...page } = pages[template];
  const one = sheet(measure, logo);
  draw(one, content, tile);
  return { ...page, layers: at.map((matrix) => ({ at: matrix, items: one.items })), cut: one.wasCut() };
}

export const pageOf = (template: Template) => pages[template];

/** Where the first code sits. Layers that move it are never turned. */
export function codeSquare({ layers }: Scene): Square {
  const { at, items } = layers[0];
  const code = items.find((item) => item.kind === "code")!;
  return { x: code.x + at[4], y: code.y + at[5], side: code.side };
}

/** Width divided by height. Of the folded table stand, only the side in front is shown. */
export const posterRatio = (template: Template) =>
  pageOf(template).width / (pageOf(template).height / (template === "table" ? 2 : 1));
