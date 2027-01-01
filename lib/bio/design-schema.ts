import "server-only";
import { z } from "zod";
import { CARD_TEXT_MAX, CARDS_MAX, choices, coverLooks, DIM_MAX, GALLERY_MAX, galleryShapes, NOTE_MAX, RATIO_MAX, RATIO_MIN, shapes, sizes, words, type Design, type Palette, type Theme } from "@/lib/bio/design";
import { icons, type IconName } from "@/lib/bio/icons";
import { ABOUT_MAX, cleanText, ITEM_TITLE_MAX, ITEMS_MAX, PAGE_TITLE_MAX } from "@/lib/bio/limits";
import { linkItems } from "@/lib/bio/design";

const keys = <Options extends object>(options: Options) => z.enum(Object.keys(options) as [Extract<keyof Options, string>, ...Extract<keyof Options, string>[]]);
/** Cuts a text, and never leaves half an emoji: the database refuses those. */
const cut = (text: string, max: number) => text.slice(0, max).replace(/\p{Cs}/gu, "").trim();
/** One line. Cut instead of refused, so a draft is always saved. */
const line = (max: number) => z.string().max(max * 4).transform((typed) => cut(cleanText(typed), max));
/** Several lines, but never more than one empty line between two. */
const lines = (max: number) =>
  z.string().max(max * 4).transform((typed) =>
    cut(typed.slice(0, max * 2).split(/\r?\n/).map(cleanText).join("\n").replace(/\n{3,}/g, "\n\n").trim(), max),
  );

const hex = z.string().toLowerCase().regex(/^#[0-9a-f]{6}$/);
const palette = z.object({ bg: hex, bg2: hex, card: hex, text: hex, accent: hex }) satisfies z.ZodType<Palette>;
/** Colours and words from a list only, because they become part of the page's styles. */
export const themeSchema = z.object({
  template: z.string().regex(/^[a-z]{1,20}$/),
  mode: keys(choices.mode),
  font: keys(choices.font),
  shape: keys(choices.shape),
  spacing: keys(choices.spacing),
  shadow: keys(choices.shadow),
  button: keys(choices.button),
  background: keys(choices.background),
  align: keys(choices.align),
  portrait: keys(choices.portrait).default("circle"),
  light: palette,
  dark: palette,
}) satisfies z.ZodType<Theme>;

const cardId = z.string().regex(/^[\w-]{1,40}$/);
// What was added later has a default, so a design from before still looks the same.
const moment = z.iso.datetime().nullable().default(null);
const base = { id: cardId, size: keys(sizes), hidden: z.boolean(), from: moment, until: moment };
const icon = z.union([z.literal("none"), z.string().refine((name): name is IconName => Object.hasOwn(icons, name))]).nullable();
const image = z.uuid().nullable();
const linked = { linkId: z.uuid(), title: line(ITEM_TITLE_MAX), icon, image };
const percent = z.int().min(0).max(100).default(50);
const picture = z
  .object({
    kind: z.literal("image"), image, alt: line(NOTE_MAX), caption: line(ITEM_TITLE_MAX).default(""), linkId: z.uuid().nullable(),
    words: keys(words).default("over"), x: percent, y: percent, ratio: z.number().min(RATIO_MIN).max(RATIO_MAX).nullable().default(null),
    shape: keys(shapes).optional(), ...base,
  })
  // The size used to decide the shape too.
  .transform(({ shape, size, ...rest }) =>
    shape ? { ...rest, size, shape } : { ...rest, size: size === "small" ? size : ("wide" as const), shape: size === "wide" ? ("wide" as const) : ("square" as const) },
  );
const card = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("link"), note: line(NOTE_MAX), ...linked, ...base }),
  z.object({ kind: z.literal("featured"), note: line(NOTE_MAX), ...linked, ...base }),
  z.object({ kind: z.literal("social"), top: z.boolean().default(false), ...linked, ...base }),
  z.object({ kind: z.literal("heading"), title: line(ITEM_TITLE_MAX), ...base }),
  z.object({ kind: z.literal("text"), text: lines(CARD_TEXT_MAX), ...base }),
  picture,
  z
    .object({
      kind: z.literal("gallery"),
      shape: keys(galleryShapes),
      pictures: z.array(z.object({ id: cardId, image: z.uuid(), alt: line(NOTE_MAX), caption: line(ITEM_TITLE_MAX), linkId: z.uuid().nullable(), x: percent, y: percent })).max(GALLERY_MAX),
      ...base,
    })
    // Half of a phone is too narrow for a row to swipe.
    .transform((card) => ({ ...card, size: card.size === "large" ? card.size : ("wide" as const) })),
]);

export const designSchema = z
  .object({
    v: z.literal(1),
    title: line(PAGE_TITLE_MAX),
    about: line(ABOUT_MAX),
    photo: z.uuid().nullable(),
    cover: z.object({ image: z.uuid(), look: keys(coverLooks), x: percent, y: percent }).nullable().default(null),
    backdrop: z.object({ image: z.uuid(), x: percent, y: percent, dim: z.int().min(0).max(DIM_MAX) }).nullable().default(null),
    highlight: cardId.nullable().default(null),
    showCounts: z.boolean(),
    theme: themeSchema,
    cards: z.array(card).max(CARDS_MAX),
  })
  .refine(({ cards }) => new Set(cards.map(({ id }) => id)).size === cards.length)
  .refine((design) => linkItems(design as Design).length <= ITEMS_MAX);

/** From the database. Null when it is not a design this version understands. */
export const readDesign = (stored: unknown): Design | null => designSchema.safeParse(stored).data ?? null;
