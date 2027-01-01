import { contrast, READABLE } from "@/lib/bio/colors";
import type { IconName } from "@/lib/bio/icons";
import { ITEM_TITLE_MAX } from "@/lib/bio/limits";

/** What a bio page is made of. The editor, the server and the public page share it. */
export const CARDS_MAX = 50;
export const CARD_TEXT_MAX = 400;
export const NOTE_MAX = 120;

export const sizes = { small: "Small", wide: "Wide", large: "Large" } as const;
export type Size = keyof typeof sizes;

/** For pictures, where the height comes from the shape. */
export const pictureSizes: Record<Size, string> = { small: "Half", wide: "Full width", large: "Edge to edge" };
export const shapes = { original: "Whole picture", square: "Square", wide: "Wide", tall: "Tall" } as const;
export const words = { over: "On the picture", under: "Below it", none: "Hidden" } as const;
export const coverLooks = { above: "Above your photo", behind: "Behind your name" } as const;

/** The part of a picture that stays in view when it is cut, in percent from the left and the top. */
export type Focus = { x: number; y: number };
export const MIDDLE: Focus = { x: 50, y: 50 };
/** How a picture card is drawn. `ratio` is width by height, null for pictures from before it was kept. */
export type PictureLook = Focus & { shape: keyof typeof shapes; words: keyof typeof words; ratio: number | null };
export type Cover = Focus & { image: string; look: keyof typeof coverLooks };
/** The picture behind the whole page. `dim` is how much black lies over it, in percent. */
export type Backdrop = Focus & { image: string; dim: number };
export const DIM_MAX = 90;
/** White text stays readable on a white picture from here on, so it is where a new one starts. */
export const DIM_SAFE = 55;
export const GALLERY_MIN = 2;
export const GALLERY_MAX = 10;
/** Cut to one shape, so that the row has one height. */
export const galleryShapes = { square: "Square", wide: "Wide", tall: "Tall" } as const;
export const gallerySizes = { wide: pictureSizes.wide, large: pictureSizes.large };
export type GalleryPicture = Focus & { id: string; image: string; alt: string; caption: string; linkId: string | null };
export const RATIO_MIN = 0.2;
export const RATIO_MAX = 5;

type Base = {
  /** Made in the browser, and only used to tell cards apart. */
  id: string;
  size: Size;
  /** Stays in the editor. Visitors do not get it. */
  hidden: boolean;
  /** Visitors get it only between these moments. Null has no start or no end. */
  from: string | null;
  until: string | null;
};
/** `icon`: null draws the logo that belongs to the address, "none" draws nothing. */
type Linked = { linkId: string; title: string; icon: IconName | "none" | null; image: string | null };
export type Card = Base &
  (
    | ({ kind: "link"; note: string } & Linked)
    | ({ kind: "featured"; note: string } & Linked)
    | ({ kind: "social"; /** A small icon under the name instead of a card. */ top: boolean } & Linked)
    | { kind: "heading"; title: string }
    | { kind: "text"; text: string }
    | ({ kind: "image"; image: string | null; alt: string; caption: string; linkId: string | null } & PictureLook)
    | { kind: "gallery"; shape: keyof typeof galleryShapes; pictures: GalleryPicture[] }
  );
export type CardKind = Card["kind"];
export const kindNames: Record<CardKind, string> = {
  link: "Link", social: "Social profile", featured: "Featured link", heading: "Heading", text: "Text", image: "Picture", gallery: "Gallery",
};

export type Palette = { bg: string; /** Second colour of a background with two. */ bg2: string; card: string; text: string; accent: string };

export const choices = {
  mode: { auto: "Like their device", light: "Always light", dark: "Always dark" },
  font: { sans: "Clean", rounded: "Rounded", serif: "Serif", slab: "Typewriter", mono: "Code", narrow: "Narrow", elegant: "Elegant", hand: "Handwritten", heavy: "Heavy" },
  shape: { square: "Square", soft: "Soft", round: "Round", pill: "Very round" },
  spacing: { tight: "Close", normal: "Normal", airy: "Wide" },
  shadow: { none: "None", soft: "Soft", hard: "Solid" },
  button: { card: "Filled", outline: "Outline", solid: "Main colour", glass: "Glass" },
  background: { plain: "One colour", fade: "Two colours", dots: "Dots", lines: "Lines" },
  align: { center: "In the middle", left: "On the left" },
  portrait: { circle: "Circle", soft: "Soft corners", square: "Square", arch: "Arch" },
} as const;
type Choices = { [Name in keyof typeof choices]: keyof (typeof choices)[Name] };
export type Theme = Choices & { /** The template it began with. */ template: string; light: Palette; dark: Palette };

export type Design = {
  v: 1;
  title: string;
  about: string;
  /** Id of the profile photo. */
  photo: string | null;
  /** The large picture at the top. */
  cover: Cover | null;
  backdrop: Backdrop | null;
  /** Id of the one card that stands out. */
  highlight: string | null;
  showCounts: boolean;
  theme: Theme;
  cards: Card[];
};

export const hasLink = (card: Card): card is Card & { linkId: string } => "linkId" in card && card.linkId !== null;

/** Every link of a card, with what it is called there. */
const linksIn = (card: Card): { linkId: string; title: string }[] => {
  if (card.kind === "gallery") return card.pictures.flatMap(({ linkId, caption, alt }) => (linkId ? [{ linkId, title: caption || alt }] : []));
  return hasLink(card) ? [{ linkId: card.linkId, title: "title" in card ? card.title : card.kind === "image" ? card.caption || card.alt : "" }] : [];
};

/** Takes links off pictures, which stay on the page without them, and drops other cards without their link. */
export const keepLinks = (cards: Card[], keep: (linkId: string) => boolean): Card[] =>
  cards.flatMap((card): Card[] => {
    if (card.kind === "gallery") return [{ ...card, pictures: card.pictures.map((one) => (one.linkId && !keep(one.linkId) ? { ...one, linkId: null } : one)) }];
    if (!hasLink(card) || keep(card.linkId)) return [card];
    return card.kind === "image" ? [{ ...card, linkId: null }] : [];
  });

/** Whether visitors get a card at this moment, as far as its two dates go. */
export const inTime = ({ from, until }: { from: string | null; until: string | null }, now = Date.now()) =>
  (!from || Date.parse(from) <= now) && (!until || Date.parse(until) > now);

export const isLinkCard = (card: Card): card is Extract<Card, { kind: "link" | "featured" | "social" }> =>
  card.kind === "link" || card.kind === "featured" || card.kind === "social";

/** Drawn in the row of icons under the name, and not in the grid. */
export const isTop = (card: Card) => card.kind === "social" && card.top;

/** Ids of all pictures of a design. */
export const pictureIds = (design: Design): string[] => [
  ...new Set(
    [design.photo, design.cover?.image ?? null, design.backdrop?.image ?? null, ...design.cards.flatMap((card) => (card.kind === "gallery" ? card.pictures.map(({ image }) => image) : "image" in card ? [card.image] : []))].filter((id) => id !== null),
  ),
];

/** Takes out pictures that an admin erased, or that never belonged to the page. */
export function withPictures(design: Design, kept: Set<string>): Design {
  if (pictureIds(design).every((id) => kept.has(id))) return design;
  const own = (id: string | null) => (id && kept.has(id) ? id : null);
  return {
    ...design,
    photo: own(design.photo),
    cover: design.cover && own(design.cover.image) ? design.cover : null,
    backdrop: design.backdrop && own(design.backdrop.image) ? design.backdrop : null,
    cards: design.cards.map((card) =>
      card.kind === "gallery" ? { ...card, pictures: card.pictures.filter(({ image }) => kept.has(image)) } : "image" in card ? { ...card, image: own(card.image) } : card,
    ),
  };
}

/** The links of a design, each once, in the order of the page. Shown when one of its cards is. */
export function linkItems(design: Design): { linkId: string; title: string; hidden: boolean }[] {
  const items = new Map<string, { linkId: string; title: string; hidden: boolean }>();
  for (const card of design.cards) {
    for (const { linkId, title } of linksIn(card)) {
      const known = items.get(linkId);
      if (!known) items.set(linkId, { linkId, title, hidden: card.hidden });
      else {
        known.hidden &&= card.hidden;
        known.title ||= title;
      }
    }
  }
  return [...items.values()].map((item) => ({ ...item, title: (item.title || "Picture").slice(0, ITEM_TITLE_MAX) }));
}

type Item = { linkId: string; title: string; hidden: boolean };
/**
 * Brings a design in line with the plain list of links. The two differ when an older version
 * of the app changed the page, or when the page is from before there were designs.
 */
export function reconcile(design: Design, page: { title: string; about: string; photo: string | null; showCounts: boolean }, items: Item[]): Design {
  const wanted = new Map(items.map((item) => [item.linkId, item]));
  const used = new Set<string>();
  const cards = keepLinks(design.cards, (linkId) => wanted.has(linkId)).map((card): Card => {
    if (card.kind === "gallery") for (const { linkId } of linksIn(card)) used.add(linkId);
    const item = hasLink(card) ? wanted.get(card.linkId) : undefined;
    if (!hasLink(card) || !item) return card;
    // Further cards with the same link keep their own title.
    const first = !used.has(card.linkId);
    used.add(card.linkId);
    return first ? { ...card, hidden: item.hidden, ...("title" in card ? { title: item.title } : {}) } : card;
  });
  for (const { linkId, title, hidden } of items) {
    if (!used.has(linkId)) cards.push({ id: linkId.slice(-12), kind: "link", size: "wide", hidden, from: null, until: null, linkId, title, note: "", icon: null, image: null });
  }
  return { ...design, ...page, cards };
}

/** Written in any order: what comes from the database has its parts in another one. */
export const sameTheme = (a: Theme, b: Theme): boolean => {
  const text = ({ light, dark, ...rest }: Theme) => JSON.stringify([rest, light, dark].map((part) => Object.entries(part).sort(([one], [two]) => (one < two ? -1 : 1))));
  return text(a) === text(b);
};

/** Colours that are hard to read, in words for the editor. On a picture, only the cards have a colour of their own. */
export function contrastProblems(theme: Theme, onPicture = false): string[] {
  const modes = theme.mode === "auto" ? (["light", "dark"] as const) : [theme.mode];
  return modes.flatMap((mode) => {
    const { bg, bg2, card, text } = theme[mode];
    const grounds: [string, string][] = onPicture ? [] : [["background", bg]];
    if (theme.background === "fade" && !onPicture) grounds.push(["second background colour", bg2]);
    if (theme.button === "card" || theme.button === "glass") grounds.push(["cards", card]);
    return grounds.filter(([, colour]) => contrast(text, colour) < READABLE).map(([name]) => `In ${mode} mode, the text is hard to read on the ${name}.`);
  });
}
