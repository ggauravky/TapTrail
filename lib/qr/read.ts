import jsQR from "jsqr";

/** Reads a code the way a phone would find it: dark on light, from pixels only. */
export const readQr = (pixels: Uint8ClampedArray, width: number): string | null =>
  jsQR(pixels, width, pixels.length / 4 / width, { inversionAttempts: "dontInvert" })?.data ?? null;
