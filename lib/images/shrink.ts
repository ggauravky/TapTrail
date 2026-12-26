import { FILE_BYTES, IMAGE_ACCEPT, IMAGE_BYTES, IMAGE_SIDE } from "@/lib/images/limits";

/** Its message goes to the user. */
export class ShrinkError extends Error {}

/**
 * Browser only: draws the photo again, smaller. The new file has none of the
 * details a camera writes, such as the place, so those never leave the device.
 */
export async function shrinkImage(file: File): Promise<Blob> {
  if (!IMAGE_ACCEPT.split(",").includes(file.type)) throw new ShrinkError("Choose a JPG, PNG or WebP picture.");
  if (file.size > FILE_BYTES) throw new ShrinkError("This picture is larger than 25 MB. Choose a smaller one.");

  // Turned the way the camera was held.
  const picture = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => {
    throw new ShrinkError("This picture could not be opened. Try another file.");
  });
  try {
    for (const side of [IMAGE_SIDE, 1600, 1200]) {
      const scale = Math.min(1, side / Math.max(picture.width, picture.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(picture.width * scale));
      canvas.height = Math.max(1, Math.round(picture.height * scale));
      const context = canvas.getContext("2d");
      if (!context) break;
      context.imageSmoothingQuality = "high";
      context.drawImage(picture, 0, 0, canvas.width, canvas.height);
      // Safari cannot write WebP and sends a PNG instead, which keeps see-through
      // parts too. A photo as PNG is large, so JPG comes next, on white.
      const first = await toBlob(canvas, "image/webp");
      if (first && first.size <= IMAGE_BYTES) return first;
      context.globalCompositeOperation = "destination-over";
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      const second = await toBlob(canvas, "image/jpeg");
      if (second && second.size <= IMAGE_BYTES) return second;
    }
    throw new ShrinkError("This picture is too large. Choose a smaller one.");
  } finally {
    picture.close();
  }
}

const toBlob = (canvas: HTMLCanvasElement, type: string) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.9));
