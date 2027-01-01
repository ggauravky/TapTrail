import { contrast, mix, READABLE } from "@/lib/bio/colors";
import { DIM_MAX, type Palette } from "@/lib/bio/design";

/** Sums over the pixels of a picture: red, green, blue and alpha, one after the other, as a canvas gives them. */
type Pixels = ArrayLike<number>;

const hexOf = (parts: number[]) => `#${parts.map((part) => Math.round(Math.min(255, Math.max(0, part))).toString(16).padStart(2, "0")).join("")}`;

/** From hue (0 to 360), saturation and lightness (0 to 1). */
export function fromHsl(hue: number, saturation: number, lightness: number): string {
  const at = (n: number) => {
    const k = (n + hue / 30) % 12;
    return 255 * (lightness - saturation * Math.min(lightness, 1 - lightness) * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return hexOf([at(0), at(8), at(4)]);
}

/** How much black a picture needs, in percent, so that white text is readable on all but its few brightest spots. */
export function dimFor(pixels: Pixels): number {
  const spots: { light: number; hex: string }[] = [];
  for (let at = 0; at + 3 < pixels.length; at += 4) {
    const hex = hexOf([pixels[at], pixels[at + 1], pixels[at + 2]]);
    spots.push({ light: contrast(hex, "#000000"), hex });
  }
  if (spots.length === 0) return 0;
  spots.sort((a, b) => a.light - b.light);
  const bright = spots[Math.floor((spots.length - 1) * 0.95)].hex;
  for (let dim = 0; dim < DIM_MAX; dim += 5) if (contrast(mix(bright, "#000000", dim / 100), "#ffffff") >= READABLE) return dim;
  return DIM_MAX;
}

/** The strongest colour of a picture and the next different one. Null for a picture without colour. */
function hues(pixels: Pixels): { first: number; second: number; strength: number } | null {
  const bins = Array.from({ length: 24 }, () => 0);
  let count = 0;
  for (let at = 0; at + 3 < pixels.length; at += 4) {
    if (pixels[at + 3] < 128) continue;
    count++;
    const [red, green, blue] = [pixels[at] / 255, pixels[at + 1] / 255, pixels[at + 2] / 255];
    const most = Math.max(red, green, blue);
    const chroma = most - Math.min(red, green, blue);
    if (chroma < 0.08) continue;
    const sixth = most === red ? ((green - blue) / chroma + 6) % 6 : most === green ? (blue - red) / chroma + 2 : (red - green) / chroma + 4;
    bins[Math.floor(sixth * 4) % 24] += chroma;
  }
  const order = bins.map((weight, bin) => ({ weight, bin })).sort((a, b) => b.weight - a.weight);
  const [best] = order;
  if (count === 0 || best.weight / count < 0.01) return null;
  const apart = (a: number, b: number) => Math.min(Math.abs(a - b), 24 - Math.abs(a - b));
  const next = order.find(({ bin, weight }) => apart(bin, best.bin) >= 3 && weight > best.weight * 0.15) ?? best;
  return { first: best.bin * 15 + 7.5, second: next.bin * 15 + 7.5, strength: Math.min(1, best.weight / count / 0.15) };
}

/** Light and dark colours that go with a picture. Their texts are always readable, whatever the picture. */
export function coloursFrom(pixels: Pixels): { light: Palette; dark: Palette } {
  const found = hues(pixels);
  const { first, second } = found ?? { first: 0, second: 0 };
  // A nearly grey picture gives nearly grey colours.
  const much = found ? 0.4 + found.strength * 0.6 : 0;
  /** The colour as it is, moved step by step until it reads on all of these. */
  const readable = (from: number, step: number, grounds: string[]) => {
    for (let lightness = from; lightness > 0 && lightness < 1; lightness += step) {
      const hex = fromHsl(first, 0.7 * much, lightness);
      if (grounds.every((ground) => contrast(hex, ground) >= READABLE)) return hex;
    }
    return step > 0 ? "#ffffff" : "#000000";
  };
  const light = { bg: fromHsl(first, 0.5 * much, 0.96), bg2: fromHsl(second, 0.5 * much, 0.89), card: "#ffffff", text: fromHsl(first, 0.4 * much, 0.13) };
  const dark = { bg: fromHsl(first, 0.35 * much, 0.08), bg2: fromHsl(second, 0.35 * much, 0.17), card: fromHsl(first, 0.3 * much, 0.13), text: fromHsl(first, 0.35 * much, 0.95) };
  return {
    light: { ...light, accent: readable(0.45, -0.02, [light.bg, light.card]) },
    dark: { ...dark, accent: readable(0.6, 0.02, [dark.bg, dark.card]) },
  };
}
