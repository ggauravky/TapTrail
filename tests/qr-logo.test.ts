import { createCanvas, loadImage } from "@napi-rs/canvas";
import { expect, it } from "vitest";
import { cleanPng, LOGO_BYTES } from "@/lib/qr/png";

const make = (width: number, height = width) => new Uint8Array(createCanvas(width, height).toBuffer("image/png"));

/** Adds a chunk after the header. The checksum is not needed here. */
function withChunk(png: Uint8Array, type: string, text: string): Uint8Array {
  const data = Buffer.from(text);
  const chunk = Buffer.alloc(12 + data.length);
  chunk.writeUInt32BE(data.length, 0);
  chunk.write(type, 4);
  data.copy(chunk, 8);
  return Buffer.concat([png.subarray(0, 33), chunk, png.subarray(33)]);
}

it("takes out text, dates and places, and keeps the picture", async () => {
  let png: Uint8Array = make(100, 40);
  for (const type of ["tEXt", "eXIf", "iTXt", "tIME"]) png = withChunk(png, type, "GPS 28.6139 77.2090");
  const clean = cleanPng(png)!;
  expect(Buffer.from(png).includes("GPS")).toBe(true);
  expect(Buffer.from(clean).includes("GPS")).toBe(false);
  const image = await loadImage(Buffer.from(clean));
  expect([image.width, image.height]).toEqual([100, 40]);
});

it("drops anything hidden behind the end of the picture", () => {
  const png = make(20);
  const clean = cleanPng(Buffer.concat([png, Buffer.from("<script>")]))!;
  expect(Buffer.from(clean).includes("<script>")).toBe(false);
});

it("refuses other files, cut-off files, and pictures that are too large", () => {
  expect(cleanPng(new Uint8Array())).toBeNull();
  expect(cleanPng(new Uint8Array(100))).toBeNull();
  expect(cleanPng(make(20).subarray(0, 60))).toBeNull();
  expect(cleanPng(make(513, 10))).toBeNull();
  expect(cleanPng(make(10, 513))).toBeNull();
  expect(cleanPng(Buffer.concat([make(20), Buffer.alloc(LOGO_BYTES)]))).toBeNull();
  expect(cleanPng(make(512))).not.toBeNull();
});
