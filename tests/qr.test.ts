import { createCanvas } from "@napi-rs/canvas";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import { colorProblem, designSchema, kitOf, LOGO_MAX, LOGO_MIN, MIN_CONTRAST, PLAIN, presets, withKit, type Design } from "@/lib/qr/design";
import { drawQr, MARGIN, minPrintMm } from "@/lib/qr/draw";
import { fillWithQr } from "@/lib/qr/paint";
import { toPdf } from "@/lib/qr/pdf";
import { LONG, pixelsOf, URL } from "./qr-formats";

describe("safety rules", () => {
  const with_ = (change: Partial<Design>): Design => ({ ...PLAIN, ...change });

  it("refuses weak contrast in any part of the code", () => {
    for (const weak of [
      with_({ color: "#999999" }),
      with_({ gradient: "down", color2: "#f2b705" }),
      with_({ cornerColor: "#ffcc00" }),
      with_({ background: "#333333" }),
      with_({ color: "#8a8a8a", background: null }),
    ]) {
      expect(colorProblem(weak)).not.toBeNull();
    }
    expect(MIN_CONTRAST).toBeGreaterThanOrEqual(4.5);
  });

  it("refuses light codes on dark, however strong the contrast", () => {
    expect(colorProblem(with_({ color: "#ffffff", background: "#000000" }))).toContain("darker");
  });

  it("ignores a second colour that is not in use", () => {
    expect(colorProblem(with_({ color2: "#ffffff" }))).toBeNull();
  });

  it("limits the logo, and refuses anything but known settings", () => {
    expect(designSchema.safeParse(with_({ logoSize: LOGO_MAX + 0.01 })).success).toBe(false);
    expect(designSchema.safeParse(with_({ logoSize: LOGO_MIN - 0.01 })).success).toBe(false);
    expect(designSchema.safeParse(with_({ color: 'red"/><script>' })).success).toBe(false);
    expect(designSchema.safeParse({ ...PLAIN, extra: 1 }).success).toBe(false);
  });

  it("uses more spare data as soon as there is a logo", () => {
    expect(drawQr(URL, PLAIN, 1).size).toBeGreaterThan(drawQr(URL, PLAIN).size);
  });

  it("keeps four empty modules on every side", async () => {
    for (const { design } of presets) {
      const drawing = drawQr(URL, design);
      const canvas = createCanvas(drawing.size * 10, drawing.size * 10);
      fillWithQr(canvas.getContext("2d") as never, drawing, null, canvas.width);
      const pixels = pixelsOf(canvas);
      const paper = pixels.slice(0, 4).join();
      const at = (x: number, y: number) => pixels.slice((y * canvas.width + x) * 4, (y * canvas.width + x) * 4 + 4).join();
      const edge = MARGIN * 10 - 1;
      for (let i = 0; i < canvas.width; i += 3) {
        for (const [x, y] of [[i, edge], [edge, i], [i, canvas.width - 1 - edge], [canvas.width - 1 - edge, i]]) {
          expect(at(x, y)).toBe(paper);
        }
      }
    }
  });

  it("asks for at least 2 cm, and for more when the code has more modules", () => {
    expect(minPrintMm(drawQr(URL, PLAIN))).toBeGreaterThanOrEqual(20);
    expect(minPrintMm(drawQr(LONG, PLAIN, 1))).toBeGreaterThan(minPrintMm(drawQr(URL, PLAIN)));
  });
});

it("makes a PDF page of exactly the chosen size", async () => {
  const data = await toPdf(drawQr(URL, PLAIN), null, 50);
  const page = await (await getDocument({ data, verbosity: 0 }).promise).getPage(1);
  const [, , width, height] = page.view;
  expect(width).toBeCloseTo((50 / 25.4) * 72, 2);
  expect(height).toBeCloseTo(width, 5);
});

it("puts the brand colours back where they were", () => {
  for (const { design } of presets) {
    const back = withKit(PLAIN, kitOf(design));
    expect(kitOf(back)).toEqual(kitOf(design));
    expect(colorProblem(back)).toBeNull();
  }
});
