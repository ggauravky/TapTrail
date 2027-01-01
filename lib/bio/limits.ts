/** Limits of a bio page, shared by the editor and the server. */
export const ITEMS_MAX = 30;
export const ITEM_TITLE_MAX = 80;
export const PAGE_TITLE_MAX = 60;
export const ABOUT_MAX = 160;
/** Widths in which a picture is sent, so a phone does not load the one for a large screen. */
export const PICTURE_WIDTHS = [480, 800, 1280] as const;
/** Earlier photos count too, because TapTrail keeps them. */
export const PHOTOS_MAX = 100;
/** Names a page may take in 30 days: the first and three changes. */
export const NAMES_PER_MONTH = 4;

/** One line without control characters, and without signs that turn the direction of text around. */
export const cleanText = (text: string) =>
  text.replace(/[\u202A-\u202E\u2066-\u2069]/g, "").replace(/[\p{Cc}\s]+/gu, " ").trim();
