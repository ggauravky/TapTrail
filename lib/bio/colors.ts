/** Small colour sums for bio pages. Every colour is "#rrggbb", checked before it is stored. */
export const isHex = (text: string) => /^#[0-9a-f]{6}$/.test(text);

const parts = (hex: string) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));

/** `share` of the second colour in the first. */
export function mix(first: string, second: string, share: number): string {
  const other = parts(second);
  return `#${parts(first).map((value, at) => Math.round(value + (other[at] - value) * share).toString(16).padStart(2, "0")).join("")}`;
}

/** As WCAG defines it. */
function light(hex: string): number {
  const [red, green, blue] = parts(hex).map((value) => {
    const part = value / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** From 1 (the same) to 21 (black on white). Text needs 4.5. */
export function contrast(first: string, second: string): number {
  const [low, high] = [light(first), light(second)].sort((a, b) => a - b);
  return (high + 0.05) / (low + 0.05);
}
export const READABLE = 4.5;

/** Black or white, whichever reads better. One of the two always reaches 4.5. */
export const inkOn = (background: string) => (contrast("#000000", background) >= contrast("#ffffff", background) ? "#000000" : "#ffffff");

/** The colour for less important text: as faint as it can be and still readable on all of these. */
export function softer(text: string, backgrounds: string[]): string {
  for (let share = 0.36; share > 0; share -= 0.04) {
    const faint = mix(text, backgrounds[0], share);
    if (backgrounds.every((background) => contrast(faint, background) >= READABLE)) return faint;
  }
  return text;
}
