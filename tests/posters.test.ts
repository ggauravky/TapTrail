import { inflateSync } from "node:zlib";
import { createCanvas } from "@napi-rs/canvas";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import { designSource, SOURCE_MAX, sourceName, toCopySource } from "@/lib/links/source";
import { ACTION_MAX, contentSchema, HEADING_MAX, TEMPLATES, templates, TEXT_MAX, type Content } from "@/lib/posters/content";
import { codeSquare } from "@/lib/posters/scene";
import { minPrintMm } from "@/lib/qr/draw";
import { presets } from "@/lib/qr/design";
import { readQr } from "@/lib/qr/read";
import { aroundCode, build, LONGEST, makeLogo, measure, pdf, render, whole } from "./poster-kit";

const fill = (text: string, max: number) => text.repeat(max).slice(0, max);
const texts: Record<string, Pick<Content, "heading" | "text" | "action">> = {
  empty: { heading: "", text: "", action: "" },
  "one endless word": { heading: "W".repeat(HEADING_MAX), text: "W".repeat(TEXT_MAX), action: "W".repeat(ACTION_MAX) },
  "many words": { heading: fill("Grosse Ausstellung ", HEADING_MAX), text: fill("many small words ", TEXT_MAX), action: fill("scan me ", ACTION_MAX) },
  "many lines": { heading: "a\nb", text: fill("a\n", TEXT_MAX), action: "x" },
  Hindi: { heading: fill("आज का मेन्यू ", HEADING_MAX), text: fill("यह एक लंबा विवरण है ", TEXT_MAX), action: fill("स्कैन करें ", ACTION_MAX) },
  Japanese: { heading: fill("夏の特別セール", HEADING_MAX), text: fill("新しいメニューができました", TEXT_MAX), action: fill("読み取る", ACTION_MAX) },
};
const logos = { none: null, wide: makeLogo(400, 40), tall: makeLogo(40, 400) };

describe.each(TEMPLATES)("%s", (template) => {
  const { sample } = templates[template];

  it.each(Object.entries(texts))("keeps %s on the page and apart from the code, the logo and other text", (_, text) => {
    for (const logo of Object.values(logos)) {
      const { scene } = build(template, contentSchema.parse({ ...sample, ...text }), LONGEST, logo);
      for (const { items } of scene.layers.slice(0, 1)) {
        const boxes = items.flatMap((item) => {
          if (item.kind === "path") return [];
          if (item.kind === "code") return [{ kind: "code", left: item.x, top: item.y, right: item.x + item.side, bottom: item.y + item.side }];
          if (item.kind === "logo") return [{ kind: "logo", left: item.x, top: item.y, right: item.x + item.width, bottom: item.y + item.height }];
          const width = measure(item.text, item.weight) * item.size;
          const left = item.align === "left" ? item.x : item.x - width / 2;
          // Lines of one text may touch, so the box holds a plain letter and not its accents.
          return [{ kind: "text", left, right: left + width, top: item.y - item.size * 0.7, bottom: item.y }];
        });
        for (const [index, a] of boxes.entries()) {
          expect(Math.min(a.left, a.top)).toBeGreaterThanOrEqual(0);
          expect(a.right).toBeLessThanOrEqual(scene.width + 0.01);
          expect(a.bottom).toBeLessThanOrEqual(scene.height + 0.01);
          for (const b of boxes.slice(index + 1)) {
            const over = Math.min(Math.min(a.right, b.right) - Math.max(a.left, b.left), Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
            expect(over, `${a.kind} over ${b.kind}`).toBeLessThanOrEqual(0.01);
          }
        }
      }
    }
  });

  it("reads back in every ready-made style and in extreme colours", () => {
    const looks: Partial<Content>[] = [
      {},
      { main: "#ffffff", accent: "#ffffff", paper: "#ffffff" },
      { main: "#000000", accent: "#000000", paper: "#000000" },
      { main: "#ffff00", accent: "#00ffff", paper: "#ff00ff" },
      ...presets.map(({ design }) => ({ code: design })),
    ];
    for (const look of looks) {
      const made = build(template, { ...sample, ...look }, LONGEST, logos.wide);
      for (const side of [480, 260]) {
        const canvas = render(made, aroundCode(made.scene), side);
        expect(readQr(canvas.getContext("2d").getImageData(0, 0, side, side).data, side)).toBe(LONGEST);
      }
    }
  });

  if (templates[template].size.includes("mm") || build(template).scene.unit === "mm") {
    it("prints the longest link name large enough to scan", () => {
      const { scene, drawing } = build(template);
      expect(codeSquare(scene).side).toBeGreaterThanOrEqual(minPrintMm(drawing));
    });

    it("makes a PDF of the exact size, with readable codes, with and without bleed", async () => {
      const made = build(template, { ...sample, ...texts.Hindi, code: presets.find(({ design }) => design.gradient !== "none")!.design }, LONGEST, logos.wide);
      for (const bleed of [false, true]) {
        const page = await (await getDocument({ data: await pdf(made, bleed), verbosity: 0 }).promise).getPage(1);
        const extra = bleed && made.scene.bleeds ? 3 : 0;
        const [width, height] = [made.scene.width, made.scene.height].map((mm) => ((mm + 2 * extra) * 72) / 25.4);
        const size = page.getViewport({ scale: 1 });
        expect(size.width).toBeCloseTo(width, 1);
        expect(size.height).toBeCloseTo(height, 1);

        const { x, y, width: side } = aroundCode(made.scene);
        const scale = (480 / side) * (25.4 / 72);
        const canvas = createCanvas(480, 480);
        const viewport = page.getViewport({ scale, offsetX: (-(x + extra) * 480) / side, offsetY: (-(y + extra) * 480) / side });
        await page.render({ canvas: canvas as never, viewport }).promise;
        expect(readQr(canvas.getContext("2d").getImageData(0, 0, 480, 480).data, 480)).toBe(LONGEST);
      }
    });
  }

  it("draws text", () => {
    const paint = (text: Content) => {
      const made = build(template, text);
      return render(made, whole(made.scene), 300).toBuffer("image/png");
    };
    expect(paint(sample).equals(paint({ ...sample, ...texts.empty }))).toBe(false);
  });
});

it("keeps every line of a PDF as a picture, so any script prints", async () => {
  const file = Buffer.from(await pdf(build("flyer")));
  const start = file.indexOf("stream\n") + 7;
  const content = inflateSync(file.subarray(start)).toString();
  expect(content).toMatch(/\/T0 Do/);
  expect(content).not.toMatch(/\bTj\b/);
});

describe("content", () => {
  const { sample } = templates.poster;
  it("refuses long text, bad colours and unknown fields", () => {
    for (const bad of [{ heading: "x".repeat(81) }, { text: "x".repeat(301) }, { action: "x".repeat(41) }, { main: "red" }, { paper: "url(x)" }, { extra: 1 }]) {
      expect(contentSchema.safeParse({ ...sample, ...bad }).success).toBe(false);
    }
  });
  it("removes control characters", () => {
    expect(contentSchema.parse({ ...sample, heading: " a\u0000\nb ", text: "a\r\nb\u0007c" })).toMatchObject({ heading: "a b", text: "a\nb c" });
  });
});

describe("tags", () => {
  it("come from the name, and stay short and distinct", () => {
    expect(designSource("Night market")).toBe("qr-night-market");
    expect(designSource("Night market", 2)).toBe("qr-night-market-2");
    expect(designSource("मेला")).toBe("qr-design");
    const long = designSource("a very long name for a design that goes on", 12);
    expect(long.length).toBeLessThanOrEqual(SOURCE_MAX);
    expect(long).toMatch(/^qr-.*[a-z]-12$/);
  });
  it("are named, and cannot be taken by a copied link", () => {
    expect(sourceName("qr-night-market")).toBe("QR design: night-market");
    expect(toCopySource("QR")).toBeNull();
    expect(toCopySource("qr qr-poster")).toBe("poster");
    expect(toCopySource("qrious")).toBe("qrious");
  });
});
