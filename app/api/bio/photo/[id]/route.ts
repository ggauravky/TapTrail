import { adminEmail } from "@/lib/admin/access";
import { currentUserId } from "@/lib/auth";
import { widthIn } from "@/lib/bio/photo";
import { db } from "@/lib/db";
import { reportError } from "@/lib/errors";
import { fetchImage } from "@/lib/images/cloudinary";
import { imageReply } from "@/lib/images/reply";
import { isLinkId } from "@/lib/links/queries";

/** For its owner, also while the page is offline, and for admins who judge a report. */
export async function GET({ url }: Request, { params }: RouteContext<"/api/bio/photo/[id]">) {
  const userId = await currentUserId();
  if (!userId) return new Response("Sign in first", { status: 401 });
  const { id } = await params;
  const photo = isLinkId(id)
    ? await db().bioPhoto.findUnique({ where: { id }, select: { publicId: true, erasedAt: true, page: { select: { ownerId: true } } } })
    : null;
  const own = photo?.page.ownerId === userId;
  if (!photo || photo.erasedAt || (!own && !(await adminEmail(userId)))) return new Response("Not found", { status: 404 });
  try {
    return imageReply(await fetchImage(photo.publicId, widthIn(url)));
  } catch (error) {
    await reportError("Bio photo preview", error);
    return new Response("The image service does not answer", { status: 503 });
  }
}
