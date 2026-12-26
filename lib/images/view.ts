import "server-only";
import { db } from "@/lib/db";
import { linkState } from "@/lib/links/state";
import { isLinkId } from "@/lib/links/queries";

/**
 * The picture behind /i/[id] for a visitor, or why it is closed. Asked for the
 * page and again for the picture, straight from the database, so turning a link
 * off or deleting it stops both at once.
 *
 * Password and click limit are checked by the short link before it leads here.
 * "Full" is open on purpose: the last allowed visitor arrives with that count.
 */
export async function openImage(id: string) {
  if (!isLinkId(id)) return "gone";
  const image = await db().linkImage.findUnique({
    where: { id },
    select: {
      title: true,
      publicId: true,
      width: true,
      height: true,
      erasedAt: true,
      link: {
        select: {
          code: true,
          deletedAt: true,
          blockedAt: true,
          disabledAt: true,
          expiresAt: true,
          clickLimit: true,
          totalClicks: true,
          owner: { select: { blockedAt: true, deletedAt: true } },
        },
      },
    },
  });
  if (!image || image.erasedAt || image.link.deletedAt) return "gone";
  const state = linkState(image.link, new Date());
  if (state === "expired") return "expired";
  return state === "on" || state === "full" ? image : "gone";
}

export type OpenImage = Exclude<Awaited<ReturnType<typeof openImage>>, string>;
