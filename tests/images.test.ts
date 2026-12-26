import { describe, expect, it } from "vitest";
import { inspectImage } from "@/lib/images/inspect";
import { IMAGE_BYTES } from "@/lib/images/limits";
import { imageHtml } from "@/lib/images/page";
import { ownHosts } from "@/lib/links/own-hosts";
import { checkDestination } from "@/lib/links/destination";
import { extended, jpg, lossless, png, webp } from "./image-kit";

const patched = (bytes: Uint8Array, change: (copy: DataView) => void) => {
  const copy = bytes.slice();
  change(new DataView(copy.buffer));
  return copy;
};
const text = (value: string) => new TextEncoder().encode(value.padEnd(200, " "));

describe("upload check", () => {
  it.each([
    ["jpg", jpg, "jpg"],
    ["png", png, "png"],
    ["webp", webp, "webp"],
    ["lossless webp", lossless, "webp"],
    ["see-through webp", extended, "webp"],
  ])("reads type and size of a %s from its bytes", (_, bytes, type) => {
    expect(inspectImage(bytes)).toEqual({ type, width: 64, height: 48 });
  });

  it.each([
    ["a web page", text("<!doctype html><script>alert(1)</script>")],
    ["an SVG", text('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>')],
    ["a GIF", text("GIF89a")],
    ["a program", text("MZ")],
    ["a PDF", text("%PDF-1.7")],
    ["nothing", new Uint8Array()],
    ["only a JPG start", new Uint8Array(64).fill(0xff)],
    ["a cut PNG", png.slice(0, 20)],
    ["a WebP with an unknown part", patched(webp, (view) => view.setUint32(12, 0x41414141))],
  ])("refuses %s", (_, bytes) => {
    expect(inspectImage(bytes)).toBeNull();
  });

  it("refuses too many bytes, too many pixels and no pixels", () => {
    const large = new Uint8Array(IMAGE_BYTES + 1);
    large.set(png);
    expect(inspectImage(large)).toBeNull();
    expect(inspectImage(patched(png, (view) => view.setUint32(16, 2001)))).toBeNull();
    expect(inspectImage(patched(png, (view) => view.setUint32(20, 4_000_000_000)))).toBeNull();
    expect(inspectImage(patched(png, (view) => view.setUint32(16, 0)))).toBeNull();
  });
});

describe("image page", () => {
  const image = {
    title: '"><script>alert(1)</script>',
    publicId: "taptrail/secret-place",
    width: 64,
    height: 48,
    erasedAt: null,
    link: { code: "open-day" },
  } as Parameters<typeof imageHtml>[1];

  it("shows a title as text, and never where the file is", () => {
    const html = imageHtml("some-id", image);
    expect(html).not.toContain("<script>alert");
    expect(html).toContain("&#34;&#62;&#60;script");
    expect(html).not.toContain("cloudinary");
    expect(html).not.toContain("secret-place");
  });

  it("stays out of search results and can be reported", () => {
    const html = imageHtml("some-id", { ...image, title: null });
    expect(html).toContain('content="noindex, noimageindex"');
    expect(html).toContain('href="/report?link=open-day"');
  });
});

it("nobody can type the address of an image page as a destination", () => {
  const hosts = ownHosts("https://short.example", {});
  expect(checkDestination("https://short.example/i/0b1c", hosts).ok).toBe(false);
  expect(checkDestination("https://usetaptrail.vercel.app/i/0b1c", hosts).ok).toBe(false);
});
