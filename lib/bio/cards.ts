import { hasLink, isLinkCard, type Card, type Design, type GalleryPicture } from "@/lib/bio/design";
import { iconFor, siteName, type IconName } from "@/lib/bio/icons";
import { ITEM_TITLE_MAX } from "@/lib/bio/limits";
import type { ViewCard } from "@/lib/bio/view";

/** What a card needs to know about its link. */
export type LinkFacts = {
  code: string;
  /** It leads somewhere at this moment. */
  open: boolean;
  /** Empty for a link with a password or a limit, which tells nobody its address. */
  host: string | null;
  locked: boolean;
  image: boolean;
  clicks: number | null;
  /** Checked again at every visit, because pages are kept in Redis for a while. */
  expiresAt?: string | null;
};

const under = ({ locked, image, host }: LinkFacts) => (locked ? "Needs a password" : image ? "Picture" : (host?.replace(/^www\./, "") ?? ""));
// A logo would tell where a locked link leads.
const found = ({ locked, image, host }: LinkFacts): IconName => (locked ? "lock" : image ? "picture" : ((host && iconFor(host)) || "link"));

/** One picture of a gallery, as a picture card. */
const pictureFace = ({ image, alt, caption, x, y }: GalleryPicture, shape: "square" | "wide" | "tall", link?: LinkFacts): ViewCard => ({
  kind: "image", size: "wide", title: alt, text: caption, icon: null, image, code: link?.open ? link.code : null, locked: link?.locked ?? false, clicks: null,
  expiresAt: link?.expiresAt ?? null, look: { shape, words: "over", x, y, ratio: null },
});

/** The face of any card, with a way to look up links. */
export function faceWith(card: Card, find: (linkId: string) => LinkFacts | undefined): ViewCard {
  if (card.kind !== "gallery") return cardFace(card, hasLink(card) ? find(card.linkId) : undefined);
  return { ...cardFace(card), pictures: card.pictures.map((one) => pictureFace(one, card.shape, one.linkId ? find(one.linkId) : undefined)) };
}

/** The same card with the addresses of its pictures instead of their ids. */
export const withAddresses = <Face extends ViewCard>(face: Face, address: (id: string) => string): Face => ({
  ...face,
  image: face.image && address(face.image),
  ...(face.pictures ? { pictures: face.pictures.map((one) => ({ ...one, image: one.image && address(one.image) })) } : {}),
});

/** How a card looks. `image` stays the id of the picture. */
export function cardFace(card: Card, link?: LinkFacts): ViewCard {
  const bare: ViewCard = { kind: card.kind, size: card.size, title: "", text: "", icon: null, image: null, code: null, locked: false, clicks: null, expiresAt: link?.expiresAt ?? null };
  if (card.kind === "gallery") return bare;
  if (card.kind === "heading") return { ...bare, title: card.title };
  if (card.kind === "text") return { ...bare, text: card.text };
  const code = link?.open ? link.code : null;
  if (card.kind === "image") {
    const { alt, caption, image, shape, words, x, y, ratio } = card;
    return { ...bare, title: alt, text: caption, image, code, locked: link?.locked ?? false, look: { shape, words, x, y, ratio } };
  }
  const title = card.title || link?.code || "";
  const line = card.kind === "social" ? "" : card.note || (link ? under(link) : "");
  return {
    ...bare,
    title,
    text: line === title ? "" : line,
    icon: card.icon === "none" ? null : (card.icon ?? (link ? found(link) : "link")),
    image: card.image,
    code,
    locked: link?.locked ?? false,
    clicks: link?.clicks ?? null,
    top: card.kind === "social" && card.top,
  };
}

/** Whether visitors get a card: hidden ones, empty ones, and those whose link leads nowhere are left out. */
export function isShown(card: Card, link?: LinkFacts): boolean {
  if (card.hidden) return false;
  if (card.kind === "heading") return card.title !== "";
  if (card.kind === "text") return card.text !== "";
  if (card.kind === "image") return card.image !== null;
  if (card.kind === "gallery") return card.pictures.length > 0;
  return link?.open === true;
}

/** A first title for a new card. Nothing that a password or a limit would keep back. */
export const firstTitle = (link: LinkFacts & { title?: string | null }) =>
  (link.image ? link.title || "Picture" : link.host ? (siteName(link.host) ?? link.host.replace(/^www\./, "")) : link.code).slice(0, ITEM_TITLE_MAX);

/** The same card again, right after the first. */
export function duplicated(design: Design, id: string, fresh: string): Design {
  const at = design.cards.findIndex((card) => card.id === id);
  return at < 0 ? design : { ...design, cards: design.cards.toSpliced(at + 1, 0, { ...design.cards[at], id: fresh }) };
}

/** Another kind of card for the same link. Nothing typed gets lost on the way. */
export function asKind(card: Card, kind: "link" | "featured" | "social"): Card {
  if (!isLinkCard(card) || card.kind === kind) return card;
  const { id, size, hidden, from, until, linkId, title, icon, image } = card;
  const rest = { id, hidden, from, until, linkId, title, icon, image };
  const note = "note" in card ? card.note : "";
  if (kind === "social") return { kind, size: "small", top: false, ...rest };
  return { kind, size: kind === "featured" && size === "small" ? "large" : size, note, ...rest };
}
