"use client";

import { useEffect, useState } from "react";
import { photoUrl } from "@/components/bio-parts";

const SIDE = 48;

/** The pixels of a small copy of an own picture. All of it happens on this device. */
export async function pixelsOf(id: string): Promise<Uint8ClampedArray> {
  const picture = new Image();
  picture.src = `${photoUrl(id)}?w=480`;
  await picture.decode();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIDE;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("No canvas");
  context.drawImage(picture, 0, 0, SIDE, SIDE);
  return context.getImageData(0, 0, SIDE, SIDE).data;
}

/** Something worked out from a picture, or null until it is known. `read` has to stay the same function. */
export function useFromPixels<Result>(id: string, read: (pixels: Uint8ClampedArray) => Result): Result | null {
  const [found, setFound] = useState<{ id: string; result: Result } | null>(null);
  useEffect(() => {
    let current = true;
    // Without it the editor still works, only without advice.
    pixelsOf(id).then((pixels) => current && setFound({ id, result: read(pixels) }), () => undefined);
    return () => void (current = false);
  }, [id, read]);
  return found?.id === id ? found.result : null;
}
