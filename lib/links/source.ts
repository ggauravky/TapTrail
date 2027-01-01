/** Names the copy of a short link that was opened: /menu?via=whatsapp */
export const SOURCE_PARAM = "via";
export const QR_SOURCE = "qr";
export const SOURCE_MAX = 30;
/** Every tag that starts like this belongs to a saved design, so it counts scans. */
const DESIGN_PREFIX = `${QR_SOURCE}-`;

/** Clicks that come from a bio page, see lib/bio. */
export const BIO_SOURCE = "bio";

const names = new Map([
  [QR_SOURCE, "QR code"],
  [BIO_SOURCE, "Bio page"],
  ["whatsapp", "WhatsApp"],
  ["instagram", "Instagram"],
  ["resume", "Resume"],
]);

/** Turns typed text into a tag, or null when nothing usable is left. */
export function toSource(input: string | null): string | null {
  const tag = (input ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, SOURCE_MAX)
    .replace(/^-+|-+$/g, "");
  return tag || null;
}

export const sourceName = (source: string | null) =>
  source === null
    ? "Plain link"
    : source.startsWith(DESIGN_PREFIX)
      ? `QR design: ${source.slice(DESIGN_PREFIX.length)}`
      : (names.get(source) ?? source);

/** A tag for a copied link. It never looks like a scan, or like a click on a bio page. */
export const toCopySource = (input: string) => {
  const tag = toSource((toSource(input) ?? "").replace(/^(qr(-|$))+/, ""));
  return tag === BIO_SOURCE ? null : tag;
};

/** The tag of a design, from its name. `copy` tells apart designs with the same name. */
export function designSource(name: string, copy = 1): string {
  const end = copy > 1 ? `-${copy}` : "";
  const start = toSource(DESIGN_PREFIX + (toSource(name) ?? "design"))!;
  return start.slice(0, SOURCE_MAX - end.length).replace(/-+$/, "") + end;
}

export const taggedUrl = (url: string, source: string) => `${url}?${SOURCE_PARAM}=${source}`;
