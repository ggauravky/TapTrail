import "server-only";
import { randomUUID } from "node:crypto";
import { ownCampaign } from "@/lib/campaigns/queries";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { reportError } from "@/lib/errors";
import { destroyImage, ImageError, IMAGES_DOWN, publicIdFor, uploadImage } from "@/lib/images/cloudinary";
import { inspectImage } from "@/lib/images/inspect";
import { IMAGE_BYTES, IMAGES_PER_USER, TITLE_MAX } from "@/lib/images/limits";
import type { FormState } from "@/lib/links/actions";
import { updateCache } from "@/lib/links/cache";
import { checkAlias } from "@/lib/links/code";
import {
  checkAccount,
  checkBrowser,
  checkSpeed,
  findSubmitted,
  insertLink,
  OFFLINE,
  TAKEN,
  text,
  touchUser,
} from "@/lib/links/create";
import { hostOf } from "@/lib/links/host";
import { hasErrors, readOptions } from "@/lib/links/options";
import { isLinkId } from "@/lib/links/queries";
import { hashPassword } from "@/lib/security/password";
import { allowed } from "@/lib/security/rate-limit";
import { Denied, type Space } from "@/lib/teams/space";

export type ImageState = Omit<FormState, "errors"> & {
  errors?: NonNullable<FormState["errors"]> & { image?: string; title?: string };
  /** The new link. */
  id?: string;
};

/**
 * TapTrail's own addresses are refused as a destination, because they could lead
 * in circles. This one is safe: the server writes it, it only ever names an image
 * page, and that page never sends anyone on.
 */
export const imagePage = (id: string) => new URL(`/i/${id}`, env().NEXT_PUBLIC_APP_URL).href;

export async function createImageLink(space: Space, data: FormData): Promise<ImageState> {
  const file = data.get("image");
  const title = text(data, "title").trim();
  const alias = text(data, "alias").trim() ? checkAlias(text(data, "alias")) : null;
  const { options, errors } = readOptions(data, new Date());
  let requestKey = isLinkId(text(data, "requestKey")) ? text(data, "requestKey") : null;

  const bytes = file instanceof File && file.size <= IMAGE_BYTES ? new Uint8Array(await file.arrayBuffer()) : null;
  const image = !(file instanceof File) || file.size === 0
    ? "Choose a picture."
    : bytes && inspectImage(bytes)
      ? undefined
      : "Use a JPG, PNG or WebP picture of up to 4 MB.";
  const problems = {
    ...errors,
    image,
    title: title.length > TITLE_MAX ? `Use ${TITLE_MAX} characters or fewer.` : undefined,
    alias: alias && !alias.ok ? alias.error : undefined,
  };
  if (!bytes || image || problems.title || problems.alias || hasErrors(errors)) return { errors: problems };

  // Set once Cloudinary has the file and no link uses it yet.
  let loose: string | null = null;
  try {
    const submitted = await findSubmitted(space.id, requestKey);
    if (submitted && !submitted.deletedAt) return { ok: true, id: submitted.id };
    // Its link was deleted since, so sending the form again asks for a new one.
    if (submitted) requestKey = null;

    const refused = (await checkSpeed(space.userId)) ?? (await checkAccount(space));
    if (refused) return refused;
    if ((await db().linkImage.count({ where: { ownerId: space.id, erasedAt: null } })) >= IMAGES_PER_USER) {
      return { message: `You reached the limit of ${IMAGES_PER_USER} images. Deleted ones count too, because TapTrail keeps them.` };
    }
    const wanted = text(data, "campaignId");
    const campaign = wanted ? await ownCampaign(space.id, wanted) : null;
    if (wanted && !campaign) return { errors: { campaign: "This campaign no longer exists. Choose another one." } };
    // Asked before the upload, so a taken name costs nothing.
    if (alias?.ok && (await db().link.count({ where: { code: alias.value } })) > 0) return { errors: { alias: TAKEN } };
    const unchecked = await checkBrowser(space.userId, data);
    if (unchecked) return unchecked;
    if (!(await allowed("imageDay", space.userId))) return { message: "You reached today’s limit of 30 images." };

    const id = randomUUID();
    let stored: Awaited<ReturnType<typeof uploadImage>>;
    try {
      stored = await uploadImage(bytes, publicIdFor(id));
    } catch (error) {
      if (error instanceof ImageError) return { errors: { image: error.message } };
      // It may have arrived although the answer did not.
      loose = publicIdFor(id);
      await reportError("Upload image", error);
      return { message: IMAGES_DOWN };
    }
    loose = stored.publicId;

    await touchUser(space.id);
    const { password, ...rest } = options;
    const destination = imagePage(id);
    const link = await insertLink(
      {
        ...rest,
        ownerId: space.id,
        campaignId: campaign?.id,
        destination,
        host: hostOf(destination),
        requestKey,
        passwordHash: password ? await hashPassword(password) : null,
        image: { create: { id, ownerId: space.id, title: title || null, ...stored } },
      },
      alias?.ok ? alias.value : null,
      space,
    );
    if (!link) return { errors: { alias: TAKEN } };
    // Another request with the same key was faster, and its link has its own file.
    if ((await db().linkImage.count({ where: { id, linkId: link.id } })) > 0) loose = null;
    await updateCache([link.code], false);
    return { ok: true, id: link.id };
  } catch (error) {
    if (error instanceof Denied) return { message: error.message };
    await reportError("Create image link", error);
    return { message: OFFLINE };
  } finally {
    // Never belonged to a link, so nobody could ever see or delete it.
    if (loose) await destroyImage(loose).catch((error: unknown) => reportError("Remove unused upload", error));
  }
}
