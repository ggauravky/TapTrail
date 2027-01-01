import "server-only";
import { io } from "next/cache";
import type { LinkItem } from "@/components/link-actions";
import { db } from "@/lib/db";
import { toItem } from "@/lib/links/queries";
import { BIO_SOURCE } from "@/lib/links/source";

/** A link on the page, or one that could be put there. */
export type Choice = Pick<LinkItem, "id" | "code" | "destination" | "image" | "state" | "locked" | "clickLimit">;
export type EditorItem = { link: Choice; title: string; hidden: boolean; /** Clicks from this page. */ clicks: number };

export type EditorPage = {
  name: string;
  title: string;
  about: string;
  photo: string | null;
  showCounts: boolean;
  version: number;
  published: boolean;
  /** Disabled by TapTrail. */
  blocked: boolean;
  items: EditorItem[];
};

export const toChoice = ({ id, code, destination, image, state, locked, clickLimit }: LinkItem): Choice => ({
  id, code, destination, image, state, locked, clickLimit,
});

const linkFields = {
  id: true, code: true, destination: true, expiresAt: true, clickLimit: true, totalClicks: true, passwordHash: true,
  tags: true, createdAt: true, disabledAt: true, blockedAt: true,
  owner: { select: { blockedAt: true, deletedAt: true } },
  image: { select: { id: true, title: true } },
} as const;

/** The page as its owner sees it, also while it is offline. */
export async function getEditorPage(ownerId: string): Promise<EditorPage | null> {
  await io(); // See lib/db.ts.
  const page = await db().bioPage.findUnique({
    where: { ownerId },
    include: {
      photo: { select: { id: true, erasedAt: true } },
      items: {
        where: { removedAt: null, link: { deletedAt: null } },
        orderBy: [{ position: "asc" }, { id: "asc" }],
        include: { link: { select: linkFields } },
      },
    },
  });
  if (!page) return null;
  const rows = await db().$queryRaw<{ id: string; clicks: number }[]>`
    SELECT i."id", count(*)::int AS "clicks" FROM "BioItem" i JOIN "Click" c ON c."linkId" = i."linkId"
    WHERE i."pageId" = ${page.id}::uuid AND i."removedAt" IS NULL AND c."clickedAt" >= i."createdAt"
      AND c."source" = ${BIO_SOURCE} AND c."trafficType" = 'HUMAN' GROUP BY i."id"`;
  const clicks = new Map(rows.map((row) => [row.id, row.clicks]));
  const now = new Date();
  return {
    name: page.name,
    title: page.title ?? "",
    about: page.about ?? "",
    photo: page.photo && !page.photo.erasedAt ? page.photo.id : null,
    showCounts: page.showCounts,
    version: page.version,
    published: page.publishedAt !== null,
    blocked: page.blockedAt !== null,
    items: page.items.map(({ id, title, hiddenAt, link }) => ({
      link: toChoice(toItem({ ...link, check: null }, now)),
      title,
      hidden: hiddenAt !== null,
      clicks: clicks.get(id) ?? 0,
    })),
  };
}
