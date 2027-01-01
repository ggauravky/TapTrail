import { adminEmail } from "@/lib/admin/access";
import { currentUserId } from "@/lib/auth";
import { db } from "@/lib/db";
import { reportError } from "@/lib/errors";
import { fetchImage } from "@/lib/images/cloudinary";
import { imageReply } from "@/lib/images/reply";
import { isLinkId } from "@/lib/links/queries";
import { teamSpace } from "@/lib/teams/space";

/** For its owner, also while the link is off, and for admins who judge a report. */
export async function GET(_: Request, { params }: RouteContext<"/api/images/[id]">) {
  const userId = await currentUserId();
  if (!userId) return new Response("Sign in first", { status: 401 });
  const { id } = await params;
  const image = isLinkId(id)
    ? await db().linkImage.findUnique({
        where: { id },
        select: { ownerId: true, publicId: true, erasedAt: true, link: { select: { deletedAt: true } } },
      })
    : null;
  const own =
    image && !image.link.deletedAt && (image.ownerId === userId || (await teamSpace(userId, image.ownerId)) !== null);
  if (!image || image.erasedAt || (!own && !(await adminEmail(userId)))) {
    return new Response("Not found", { status: 404 });
  }
  try {
    return imageReply(await fetchImage(image.publicId));
  } catch (error) {
    await reportError("Image preview", error);
    return new Response("The image service does not answer", { status: 503 });
  }
}
