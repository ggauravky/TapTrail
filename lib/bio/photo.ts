import "server-only";
import { randomUUID } from "node:crypto";
import { RATIO_MAX, RATIO_MIN } from "@/lib/bio/design";
import { PHOTOS_MAX, PICTURE_WIDTHS } from "@/lib/bio/limits";
import { db } from "@/lib/db";
import { reportError } from "@/lib/errors";
import { destroyImage, ImageError, IMAGES_DOWN, publicIdFor, uploadImage } from "@/lib/images/cloudinary";
import { inspectImage } from "@/lib/images/inspect";
import { IMAGE_BYTES } from "@/lib/images/limits";
import { OFFLINE } from "@/lib/links/create";
import { isPaused, PAUSED } from "@/lib/security/pauses";
import { allowed } from "@/lib/security/rate-limit";

export type PhotoReply = { id?: string; /** Width by height. */ ratio?: number; message?: string };

/** The smaller width that an address asks for. Any other number gives the whole file, so nobody can order new copies. */
export const widthIn = (url: string) => PICTURE_WIDTHS.find((width) => String(width) === new URL(url).searchParams.get("w"));

/** A square for the photo of a person. Pictures on cards keep their shape, and CSS cuts them. */
const shapes = { photo: "c_fill,h_480,w_480", card: "c_limit,h_1600,w_1600" } as const;
export type PhotoUse = keyof typeof shapes;

/** Stores a picture for the page. Nobody but its owner sees it before a design with it is published. */
export async function storePhoto(userId: string, file: unknown, use: PhotoUse = "photo"): Promise<PhotoReply> {
  const bytes = file instanceof File && file.size > 0 && file.size <= IMAGE_BYTES ? new Uint8Array(await file.arrayBuffer()) : null;
  if (!bytes || !inspectImage(bytes)) return { message: "Use a JPG, PNG or WebP picture of up to 4 MB." };
  // Set once Cloudinary may have the file and no page uses it yet.
  let loose: string | null = null;
  try {
    if (await isPaused("bioPages")) return { message: PAUSED.bioPages };
    const page = await db().bioPage.findUnique({
      where: { ownerId: userId },
      select: { id: true, blockedAt: true, _count: { select: { photos: true } } },
    });
    if (!page) return { message: "Choose a name for your page first." };
    if (page.blockedAt) return { message: "TapTrail disabled this page, so it cannot be changed." };
    if (page._count.photos >= PHOTOS_MAX) {
      return { message: `You reached the limit of ${PHOTOS_MAX} pictures. Earlier ones count too, because TapTrail keeps them.` };
    }
    if (!(await allowed("imageDay", userId))) return { message: "You reached today’s limit of 30 images." };

    const id = randomUUID();
    loose = publicIdFor(id);
    let stored: Awaited<ReturnType<typeof uploadImage>>;
    try {
      stored = await uploadImage(bytes, loose, shapes[use]);
    } catch (error) {
      if (error instanceof ImageError) return { message: error.message };
      await reportError("Upload bio photo", error);
      return { message: IMAGES_DOWN };
    }
    await db().bioPhoto.create({ data: { id, pageId: page.id, publicId: stored.publicId, bytes: stored.bytes } });
    loose = null;
    return { id, ratio: Math.min(RATIO_MAX, Math.max(RATIO_MIN, Math.round((stored.width / stored.height) * 1000) / 1000)) };
  } catch (error) {
    await reportError("Store bio photo", error);
    return { message: OFFLINE };
  } finally {
    // Never belonged to a page, so nobody could ever see it.
    if (loose) await destroyImage(loose).catch((error: unknown) => reportError("Remove unused photo", error));
  }
}
