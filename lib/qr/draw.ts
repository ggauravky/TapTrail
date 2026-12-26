import { create } from "qrcode";
import type { Design } from "@/lib/qr/design";

/**
 * Turns an address and a design into shapes. The preview, PNG, SVG and PDF all
 * draw these same shapes, so what was checked is what gets downloaded.
 *
 * One unit is one module, the smallest square of the code. Paths only use
 * absolute M, L, C and Z, which SVG, canvas and PDF all understand, and are
 * filled with the even-odd rule.
 */

/** Empty space on every side. The QR standard asks for four modules. */
export const MARGIN = 4;
const FINDER = 7;

export type Paint =
  | string
  | { from: [string, string]; line: [x1: number, y1: number, x2: number, y2: number] }
  | { from: [string, string]; circle: [x: number, y: number, radius: number] };

export type Drawing = {
  /** Side length in modules, margin included. */
  size: number;
  background: string | null;
  shapes: { d: string; paint: Paint }[];
  logo: { x: number; y: number; width: number; height: number } | null;
};

const n = (value: number) => String(Math.round(value * 1000) / 1000);
const p = (x: number, y: number) => `${n(x)} ${n(y)}`;
/** Distance of the control points that make a curve look like a quarter circle. */
const K = 0.5523;

export type Corners = [topLeft: number, topRight: number, bottomRight: number, bottomLeft: number];

export function box(x: number, y: number, w: number, h: number, radii: number | Corners): string {
  const [a, b, c, d] = typeof radii === "number" ? [radii, radii, radii, radii] : radii;
  const [r, e] = [x + w, y + h];
  const k = 1 - K;
  return [
    `M${p(x + a, y)}L${p(r - b, y)}`,
    b ? `C${p(r - b * k, y)} ${p(r, y + b * k)} ${p(r, y + b)}` : "",
    `L${p(r, e - c)}`,
    c ? `C${p(r, e - c * k)} ${p(r - c * k, e)} ${p(r - c, e)}` : "",
    `L${p(x + d, e)}`,
    d ? `C${p(x + d * k, e)} ${p(x, e - d * k)} ${p(x, e - d)}` : "",
    `L${p(x, y + a)}`,
    a ? `C${p(x, y + a * k)} ${p(x + a * k, y)} ${p(x + a, y)}` : "",
    "Z",
  ].join("");
}

type Dark = (x: number, y: number) => boolean;

/**
 * The outline around touching modules, with rounded corners. One outline has no
 * hairlines between modules, which separate squares would show in print.
 */
function outline(dark: Dark, count: number, radius: number): string {
  // Every edge between dark and light, keeping the dark side on the right. From a
  // point where two outlines touch, the right turn stays with the same module.
  const steps = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ] as const;
  const width = count + 1;
  const edges = [0, 1, 2, 3].map(() => new Set<number>());
  for (let y = 0; y < count; y++) {
    for (let x = 0; x < count; x++) {
      if (!dark(x, y)) continue;
      if (!dark(x, y - 1)) edges[0].add(y * width + x);
      if (!dark(x + 1, y)) edges[1].add(y * width + x + 1);
      if (!dark(x, y + 1)) edges[2].add((y + 1) * width + x + 1);
      if (!dark(x - 1, y)) edges[3].add((y + 1) * width + x);
    }
  }

  let path = "";
  for (const start of edges[0]) {
    if (!edges[0].has(start)) continue;
    const turns: { x: number; y: number; into: number; out: number }[] = [];
    let at = start;
    let direction = 0;
    do {
      edges[direction].delete(at);
      at += steps[direction][0] + steps[direction][1] * width;
      const next = [1, 0, 3]
        .map((turn) => (direction + turn) % 4)
        .find((way) => edges[way].has(at) || (at === start && way === 0));
      if (next === undefined) throw new Error("Open outline");
      if (next !== direction) turns.push({ x: at % width, y: Math.floor(at / width), into: direction, out: next });
      direction = next;
    } while (at !== start || direction !== 0);
    path += turns
      .map(({ x, y, into, out }, index) => {
        const [ix, iy] = steps[into];
        const [ox, oy] = steps[out];
        const command = index === 0 ? "M" : "L";
        if (!radius) return command + p(x, y);
        const near = radius * (1 - K);
        return (
          `${command}${p(x - ix * radius, y - iy * radius)}` +
          `C${p(x - ix * near, y - iy * near)} ${p(x + ox * near, y + oy * near)} ${p(x + ox * radius, y + oy * radius)}`
        );
      })
      .join("");
    path += "Z";
  }
  return path;
}

function circles(dark: Dark, count: number): string {
  let path = "";
  for (let y = 0; y < count; y++) {
    for (let x = 0; x < count; x++) if (dark(x, y)) path += box(x + 0.01, y + 0.01, 0.98, 0.98, 0.49);
  }
  return path;
}

/** Upright bars, as tall as the run of dark modules. */
function bars(dark: Dark, count: number): string {
  let path = "";
  for (let x = 0; x < count; x++) {
    for (let y = 0; y < count; y++) {
      if (!dark(x, y)) continue;
      const top = y;
      while (dark(x, y + 1)) y++;
      path += box(x + 0.05, top + 0.02, 0.9, y - top + 0.96, 0.45);
    }
  }
  return path;
}

const dots: Record<Design["dots"], (dark: Dark, count: number) => string> = {
  square: (dark, count) => outline(dark, count, 0),
  rounded: (dark, count) => outline(dark, count, 0.28),
  flowing: (dark, count) => outline(dark, count, 0.5),
  round: circles,
  bars,
};

/** Middles of the small 5 by 5 marks that help phones with a tilted or bent code. */
function alignmentMarks(count: number): [x: number, y: number][] {
  const version = (count - 17) / 4;
  if (version < 2) return [];
  const gaps = Math.floor(version / 7) + 1;
  const step = version === 32 ? 26 : Math.ceil((count - 13) / (2 * gaps)) * 2;
  const lines = [6, ...Array.from({ length: gaps }, (_, index) => count - 7 - index * step)];
  const far = count - 7;
  return lines.flatMap((x) =>
    lines.filter((y) => !(x === 6 && (y === 6 || y === far)) && !(x === far && y === 6)).map((y): [number, number] => [x, y]),
  );
}

/** One of the three big corner marks: a ring and a middle. The proportions 1:1:3:1:1 are what phones look for. */
function finder(style: Design["corners"], x: number, y: number, right: boolean, bottom: boolean): string {
  const ring = (outer: number | Corners, inner: number | Corners, middle: number | Corners) =>
    box(x, y, 7, 7, outer) + box(x + 1, y + 1, 5, 5, inner) + box(x + 2, y + 2, 3, 3, middle);
  if (style === "square") return ring(0, 0, 0);
  if (style === "rounded") return ring(2, 1.2, 0.9);
  if (style === "circle") return ring(3.5, 2.5, 1.5);
  // The leaf keeps a sharp corner towards the outside of the code.
  const leaf = (radius: number): Corners => [
    right || bottom ? radius : 0,
    right ? 0 : radius,
    radius,
    bottom ? 0 : radius,
  ];
  return ring(leaf(2.4), leaf(1.6), leaf(1.1));
}

function paintOf({ gradient, color, color2 }: Design, count: number): Paint {
  const from: [string, string] = [color, color2];
  if (gradient === "diagonal") return { from, line: [0, 0, count, count] };
  if (gradient === "down") return { from, line: [0, 0, 0, count] };
  if (gradient === "across") return { from, line: [0, 0, count, 0] };
  if (gradient === "centre") return { from, circle: [count / 2, count / 2, count * 0.65] };
  return color;
}

/** `logo` is its width divided by its height, or null without a logo. */
export function drawQr(text: string, design: Design, logo: number | null = null): Drawing {
  // A logo covers modules, so the code then carries as much spare data as possible.
  const { modules } = create(text, { errorCorrectionLevel: logo ? "H" : "M" });
  const count = modules.size;

  let area: Drawing["logo"] = null;
  if (logo) {
    const side = count * design.logoSize;
    const [width, height] = logo > 1 ? [side, side / logo] : [side * logo, side];
    area = { x: (count - width) / 2, y: (count - height) / 2, width, height };
  }
  const covered = (x: number, y: number) =>
    area !== null &&
    x + 1 > area.x - 0.4 &&
    x < area.x + area.width + 0.4 &&
    y + 1 > area.y - 0.4 &&
    y < area.y + area.height + 0.4;
  const inFinder = (x: number, y: number) =>
    (x < FINDER && y < FINDER) || (x >= count - FINDER && y < FINDER) || (x < FINDER && y >= count - FINDER);
  const dark: Dark = (x, y) =>
    x >= 0 && y >= 0 && x < count && y < count && modules.get(y, x) === 1 && !inFinder(x, y) && !covered(x, y);

  const far = count - FINDER;
  const marks =
    finder(design.corners, 0, 0, false, false) +
    finder(design.corners, far, 0, true, false) +
    finder(design.corners, 0, far, false, true);
  // Separate dots would break up the alignment marks, and readers then lose their place.
  const helpers = alignmentMarks(count);
  const inHelper = (x: number, y: number) => helpers.some(([a, b]) => Math.abs(x - a) <= 2 && Math.abs(y - b) <= 2);
  const loose = design.dots === "round" || design.dots === "bars";
  const body = loose
    ? dots[design.dots]((x, y) => dark(x, y) && !inHelper(x, y), count) +
      outline((x, y) => dark(x, y) && inHelper(x, y), count, 0.5)
    : dots[design.dots](dark, count);
  const paint = paintOf(design, count);

  return {
    size: count + 2 * MARGIN,
    background: design.background,
    shapes: design.cornerColor
      ? [
          { d: body, paint },
          { d: marks, paint: design.cornerColor },
        ]
      : [{ d: body + marks, paint }],
    logo: area,
  };
}

/** Width of one printed module that phones and ordinary printers still handle, in millimetres. */
const MODULE_MM = 0.5;

/** The smallest width to print, margin included, in millimetres. */
export const minPrintMm = ({ size }: Drawing) => Math.max(20, Math.ceil(size * MODULE_MM));

const SAMPLE = [
  [1, 1, 0, 1],
  [0, 1, 1, 0],
  [1, 0, 1, 1],
  [1, 1, 0, 1],
];

/** A piece of 4 by 4 modules, to show a style on a button. */
export const dotSample = (style: Design["dots"]) => dots[style]((x, y) => SAMPLE[y]?.[x] === 1, 4);
/** One corner mark of 7 by 7 modules. */
export const cornerSample = (style: Design["corners"]) => finder(style, 0, 0, false, false);
