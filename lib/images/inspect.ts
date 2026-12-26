import { IMAGE_BYTES, IMAGE_SIDE } from "@/lib/images/limits";

export type Inspected = { type: "jpg" | "png" | "webp"; width: number; height: number };

const text = (bytes: Uint8Array, at: number, length: number) =>
  String.fromCharCode(...bytes.subarray(at, at + length));

function png(bytes: Uint8Array, view: DataView): Inspected | null {
  if (text(bytes, 0, 8) !== "\x89PNG\r\n\x1a\n" || text(bytes, 12, 4) !== "IHDR") return null;
  return { type: "png", width: view.getUint32(16), height: view.getUint32(20) };
}

function jpg(bytes: Uint8Array, view: DataView): Inspected | null {
  if (view.getUint16(0) !== 0xffd8) return null;
  for (let at = 2; at + 9 < bytes.length; ) {
    if (bytes[at] !== 0xff) return null;
    const marker = bytes[at + 1];
    // Fill bytes may stand before a marker.
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    // A frame header, which has the size. C4, C8 and CC mean something else.
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { type: "jpg", height: view.getUint16(at + 5), width: view.getUint16(at + 7) };
    }
    // The picture itself starts, and there was no size before it.
    if (marker === 0xda) return null;
    at += 2 + view.getUint16(at + 2);
  }
  return null;
}

function webp(bytes: Uint8Array, view: DataView): Inspected | null {
  if (text(bytes, 0, 4) !== "RIFF" || text(bytes, 8, 4) !== "WEBP") return null;
  const size = (width: number, height: number): Inspected => ({ type: "webp", width, height });
  switch (text(bytes, 12, 4)) {
    case "VP8 ":
      return size(view.getUint16(26, true) & 0x3fff, view.getUint16(28, true) & 0x3fff);
    case "VP8L": {
      const bits = view.getUint32(21, true);
      return size((bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1);
    }
    case "VP8X":
      return size(
        1 + (view.getUint32(24, true) & 0xffffff),
        1 + (view.getUint16(27, true) | (bytes[29] << 16)),
      );
    default:
      return null;
  }
}

/**
 * Reads the type and size from the bytes themselves, never from the name or the
 * type a browser sends. Null means it is not a picture TapTrail accepts.
 * Cloudinary opens the whole picture afterwards and refuses broken ones.
 */
export function inspectImage(bytes: Uint8Array): Inspected | null {
  if (bytes.length < 40 || bytes.length > IMAGE_BYTES) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const found = png(bytes, view) ?? jpg(bytes, view) ?? webp(bytes, view);
  if (!found || !found.width || !found.height) return null;
  // The form shrinks pictures first. A huge one in a small file would only cost memory.
  return found.width <= IMAGE_SIDE && found.height <= IMAGE_SIDE ? found : null;
}
