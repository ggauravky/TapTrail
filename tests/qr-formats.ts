import { createCanvas, loadImage, Path2D, type Canvas } from "@napi-rs/canvas";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { beforeAll, expect, it, vi } from "vitest";
import { colorProblem, CORNERS, designSchema, DOTS, GRADIENTS, LOGO_MAX, PLAIN, presets, type Design } from "@/lib/qr/design";
import { drawQr, type Drawing } from "@/lib/qr/draw";
import { fillWithQr } from "@/lib/qr/paint";
import { toPdf } from "@/lib/qr/pdf";
import { readQr } from "@/lib/qr/read";
import { toSvg } from "@/lib/qr/svg";

export const URL = "https://usetaptrail.vercel.app/winter-poster?via=qr";
export const LONG = `https://usetaptrail.vercel.app/${"a-long-name-".repeat(4)}ab?via=qr`;

/** A dark, busy logo: the worst case, because it looks like modules. */
const logo = createCanvas(200, 200);
beforeAll(() => {
  vi.stubGlobal("Path2D", Path2D);
  const context = logo.getContext("2d");
  context.fillStyle = "#111111";
  context.beginPath();
  context.arc(100, 100, 100, 0, 7);
  context.fill();
  context.fillStyle = "#f2b705";
  for (let i = 0; i < 5; i++) context.fillRect(30 + i * 30, 60, 14, 80);
});

export const pixelsOf = (canvas: Canvas) => canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;

/** Reads the picture as it is, then small and blurred like a photo from further away. White shows through a transparent one. */
function read(picture: Canvas | Awaited<ReturnType<typeof loadImage>>): (string | null)[] {
  return [480, 200].map((side) => {
    const canvas = createCanvas(side, side);
    const context = canvas.getContext("2d");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, side, side);
    if (side === 200) context.filter = "blur(0.8px)";
    context.drawImage(picture, 0, 0, side, side);
    return readQr(pixelsOf(canvas), side);
  });
}

const formats = {
  async png(drawing: Drawing, withLogo: boolean) {
    const canvas = createCanvas(960, 960);
    fillWithQr(canvas.getContext("2d") as never, drawing, withLogo ? (logo as never) : null, 960);
    return loadImage(canvas.toBuffer("image/png"));
  },
  svg: (drawing: Drawing, withLogo: boolean) =>
    loadImage(Buffer.from(toSvg(drawing, withLogo ? logo.toDataURL("image/png") : null, 960))),
  async pdf(drawing: Drawing, withLogo: boolean) {
    const data = await toPdf(drawing, withLogo ? { width: 200, height: 200, data: pixelsOf(logo) } : null, 40);
    const page = await (await getDocument({ data, verbosity: 0 }).promise).getPage(1);
    const viewport = page.getViewport({ scale: 960 / page.getViewport({ scale: 1 }).width });
    const canvas = createCanvas(960, 960);
    await page.render({ canvas: canvas as never, viewport }).promise;
    return canvas;
  },
};

const styles: [string, Design, boolean][] = DOTS.flatMap((dots) =>
  CORNERS.flatMap((corners): [string, Design, boolean][] => [
    [`${dots}, ${corners}`, { ...PLAIN, dots, corners }, false],
    [
      `${dots}, ${corners}, logo and other corner colour`,
      { ...PLAIN, dots, corners, cornerColor: "#7a1f5c", logoSize: LOGO_MAX, color: "#1c5a43" },
      true,
    ],
  ]),
);
for (const gradient of GRADIENTS) {
  styles.push([
    `gradient ${gradient} at the lowest contrast, transparent`,
    { ...PLAIN, dots: "round", gradient, color: "#767676", color2: "#1f3b8a", background: null },
    false,
  ]);
}
for (const { name, design } of presets) styles.push([`preset ${name}`, design, false], [`preset ${name} with logo`, design, true]);

/** One file per format, so they run side by side. */
export function testFormat(format: keyof typeof formats) {
  it.each(styles)("reads back: %s", async (_, design, withLogo) => {
    expect(colorProblem(design)).toBeNull();
    expect(designSchema.safeParse(design).success).toBe(true);
    expect(read(await formats[format](drawQr(URL, design, withLogo ? 1 : null), withLogo))).toEqual([URL, URL]);
  });

  it("reads back the longest name, with a wide and a tall logo", async () => {
    for (const shape of [4, 1, 0.25]) {
      const picture = await formats[format](drawQr(LONG, { ...presets[1].design, logoSize: LOGO_MAX }, shape), true);
      expect(read(picture)[0]).toBe(LONG);
    }
  });
}
