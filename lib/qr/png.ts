/** Limits for a stored logo. The browser shrinks pictures to fit, see lib/qr/logo.ts. */
export const LOGO_PIXELS = 512;
export const LOGO_BYTES = 80 * 1024;

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
/** What a picture needs. Everything else, such as text, dates or a place, is left out. */
const NEEDED = new Set(["IHDR", "PLTE", "tRNS", "IDAT", "IEND"]);

/** Checks that the bytes are a small PNG and returns it without metadata, or null. */
export function cleanPng(bytes: Uint8Array): Uint8Array<ArrayBuffer> | null {
  if (bytes.length > LOGO_BYTES || SIGNATURE.some((byte, index) => bytes[index] !== byte)) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const kept: Uint8Array[] = [bytes.subarray(0, 8)];
  const seen = new Set<string>();

  for (let at = 8; at + 12 <= bytes.length; ) {
    const length = view.getUint32(at);
    const end = at + 12 + length;
    if (end > bytes.length) return null;
    const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    if (seen.size === 0) {
      if (type !== "IHDR" || length !== 13) return null;
      const [width, height] = [view.getUint32(at + 8), view.getUint32(at + 12)];
      if (!width || !height || width > LOGO_PIXELS || height > LOGO_PIXELS) return null;
    }
    seen.add(type);
    if (NEEDED.has(type)) kept.push(bytes.subarray(at, end));
    if (type === "IEND") {
      if (!seen.has("IDAT")) return null;
      const clean = new Uint8Array(kept.reduce((sum, part) => sum + part.length, 0));
      let to = 0;
      for (const part of kept) {
        clean.set(part, to);
        to += part.length;
      }
      return clean;
    }
    at = end;
  }
  return null;
}
