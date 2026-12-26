import { LOGO_BYTES, LOGO_PIXELS } from "@/lib/qr/png";

/** Browser only: turns a chosen picture into a small PNG. The file itself is never sent. */

export type Logo = {
  /** Data address of the PNG, so files that contain it work on their own. */
  url: string;
  image: HTMLImageElement;
  width: number;
  height: number;
  /** Set once it is stored. */
  id: string | null;
};

const TYPES = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"];
export const LOGO_ACCEPT = TYPES.join(",");
const FILE_BYTES = 10 * 1024 * 1024;

/** Its message goes to the user. */
export class LogoError extends Error {}

async function loadImage(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

async function toLogo(blob: Blob, id: string | null): Promise<Logo> {
  const url = await toDataUrl(blob);
  const image = await loadImage(url);
  return { url, image, width: image.naturalWidth, height: image.naturalHeight, id };
}

export async function readLogo(file: File): Promise<Logo> {
  if (!TYPES.includes(file.type)) throw new LogoError("Choose a PNG, JPG, WebP or SVG picture.");
  if (file.size > FILE_BYTES) throw new LogoError("This picture is larger than 10 MB. Choose a smaller one.");

  const address = URL.createObjectURL(file);
  try {
    const image = await loadImage(address).catch(() => {
      throw new LogoError("This picture could not be opened. Try another file.");
    });
    // Some browsers give an SVG without a size no size at all.
    const [width, height] = [image.naturalWidth || LOGO_PIXELS, image.naturalHeight || LOGO_PIXELS];
    if (Math.max(width, height) > 6 * Math.min(width, height)) {
      throw new LogoError("This picture is too long and thin for a QR code. Use one closer to a square.");
    }
    for (const side of [LOGO_PIXELS, 384, 256, 192, 128]) {
      const scale = side / Math.max(width, height);
      // Small pictures stay as they are. Drawings may grow, they have no pixels.
      const fit = file.type === "image/svg+xml" ? scale : Math.min(1, scale);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(width * fit));
      canvas.height = Math.max(1, Math.round(height * fit));
      const context = canvas.getContext("2d");
      if (!context) break;
      context.imageSmoothingQuality = "high";
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (blob && blob.size <= LOGO_BYTES) return await toLogo(blob, null);
    }
    throw new LogoError("This picture has too much detail for a logo. Try a simpler one.");
  } finally {
    URL.revokeObjectURL(address);
  }
}

const stored = new Map<string, Promise<Logo>>();

/** A stored logo, fetched once per visit. */
export function fetchLogo(id: string): Promise<Logo> {
  let logo = stored.get(id);
  if (!logo) {
    logo = fetch(`/api/qr/logos/${id}`).then(async (reply) => {
      if (!reply.ok) throw new LogoError("Your logo could not be loaded. Try again.");
      return toLogo(await reply.blob(), id);
    });
    logo.catch(() => stored.delete(id));
    stored.set(id, logo);
  }
  return logo;
}

/** Colours and see-through parts of every pixel, for the PDF. */
export function pixelsOf({ image, width, height }: Logo) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("No canvas");
  context.drawImage(image, 0, 0);
  return { width, height, data: context.getImageData(0, 0, width, height).data };
}
