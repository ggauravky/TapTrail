import "server-only";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { hasPass } from "@/lib/images/pass";
import { linkState } from "@/lib/links/state";
import { isLinkId } from "@/lib/links/queries";

/**
 * The picture behind /i/[id] for a visitor, or why it is closed. Asked for the
 * page and again for the picture, straight from the database, so turning a link
 * off or deleting it stops both at once.
 *
 * Password and click limit are checked by the short link, which then gives the
 * visitor a pass. Without one a protected picture stays closed. With one, "full"
 * is open on purpose: the last allowed visitor arrives with that count.
 */
export async function openImage(id: string, headers: Headers) {
  if (!isLinkId(id)) return { closed: "gone" } as const;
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
          passwordHash: true,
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
  if (!image || image.erasedAt || image.link.deletedAt) return { closed: "gone" } as const;
  const now = new Date();
  const state = linkState(image.link, now);
  if (state === "expired") return { closed: "expired" } as const;
  if (state !== "on" && state !== "full") return { closed: "gone" } as const;
  const { code, passwordHash, clickLimit } = image.link;
  if (passwordHash !== null || clickLimit !== null) {
    const pass = hasPass(env().VISITOR_HASH_SECRET, { imageId: id, passwordHash }, headers, now);
    if (!pass) return { closed: "locked", code, password: passwordHash !== null } as const;
  }
  const { title, publicId, width, height } = image;
  return { title, publicId, width, height, code };
}

export type OpenImage = Exclude<Awaited<ReturnType<typeof openImage>>, { closed: string }>;
