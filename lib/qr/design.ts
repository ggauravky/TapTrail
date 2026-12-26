import { z } from "zod";

/** How a QR code looks. What it says is never part of the design. */

export const DOTS = ["square", "rounded", "flowing", "round", "bars"] as const;
export const CORNERS = ["square", "rounded", "circle", "leaf"] as const;
/** Where a gradient runs, or `none` for one colour. */
export const GRADIENTS = ["none", "diagonal", "down", "across", "centre"] as const;

/** Side of the logo, as a share of the code without its margin. */
export const LOGO_MIN = 0.14;
export const LOGO_MAX = 0.24;

/** Contrast between code and background. Below this, phones start to miss it in poor light. */
export const MIN_CONTRAST = 4.5;

const color = z.string().regex(/^#[0-9a-f]{6}$/);

export const designSchema = z
  .object({
    dots: z.enum(DOTS),
    corners: z.enum(CORNERS),
    gradient: z.enum(GRADIENTS),
    color,
    /** The other end of the gradient. */
    color2: color,
    /** Null means the corners take the colour of the code. */
    cornerColor: color.nullable(),
    /** Null means transparent. */
    background: color.nullable(),
    logoSize: z.number().min(LOGO_MIN).max(LOGO_MAX),
  })
  .strict();

export type Design = z.infer<typeof designSchema>;

export const PLAIN: Design = {
  dots: "square",
  corners: "square",
  gradient: "none",
  color: "#000000",
  color2: "#1c5a43",
  cornerColor: null,
  background: "#ffffff",
  logoSize: 0.2,
};

export const presets: { name: string; design: Design }[] = [
  { name: "Plain", design: PLAIN },
  {
    name: "Trail",
    design: { ...PLAIN, dots: "flowing", corners: "rounded", color: "#17513b", cornerColor: "#15201a" },
  },
  {
    name: "Ink",
    design: { ...PLAIN, dots: "round", corners: "circle", color: "#1b2540", background: "#f4f1e8" },
  },
  {
    name: "Dusk",
    design: { ...PLAIN, dots: "rounded", corners: "leaf", gradient: "diagonal", color: "#7a1f5c", color2: "#1f3b8a" },
  },
  {
    name: "Rain",
    design: { ...PLAIN, dots: "bars", corners: "circle", gradient: "down", color: "#0b5563", color2: "#123047" },
  },
];

export function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const value = parseInt(hex.slice(at, at + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Every colour a part of the code can have. Between two gradient ends, nothing is lighter than the lighter end. */
const inks = ({ gradient, color, color2, cornerColor }: Design) => [
  color,
  ...(gradient === "none" ? [] : [color2]),
  ...(cornerColor ? [cornerColor] : []),
];

/** Contrast of the lightest part of the code. Below 1, the code is lighter than its background. */
export function contrast(design: Design): number {
  const paper = luminance(design.background ?? "#ffffff") + 0.05;
  return Math.min(...inks(design).map((ink) => paper / (luminance(ink) + 0.05)));
}

/** Why phones could fail to read these colours, or null when they are fine. */
export function colorProblem(design: Design): string | null {
  const ratio = contrast(design);
  if (ratio >= MIN_CONTRAST) return null;
  return ratio < 1
    ? "The code has to be darker than its background. Many phones cannot read light codes on dark."
    : "The colours are too close to each other. Make the code darker or the background lighter.";
}

export const NAME_MAX = 60;

/** The brand kit keeps each colour with its job, so one click can put them all back. */
export const kitSchema = z
  .object({ color, color2: color.nullable(), cornerColor: color.nullable(), background: color.nullable() })
  .strict();
export type KitColors = z.infer<typeof kitSchema>;

export const kitOf = ({ gradient, color, color2, cornerColor, background }: Design): KitColors => ({
  color,
  color2: gradient === "none" ? null : color2,
  cornerColor,
  background,
});

export const withKit = (design: Design, { color2, ...kit }: KitColors): Design => ({
  ...design,
  ...kit,
  ...(color2
    ? { color2, gradient: design.gradient === "none" ? ("diagonal" as const) : design.gradient }
    : { gradient: "none" as const }),
});
