/** Names the copy of a short link that was opened: /menu?via=whatsapp */
export const SOURCE_PARAM = "via";
export const QR_SOURCE = "qr";
export const SOURCE_MAX = 30;

const names = new Map([
  [QR_SOURCE, "QR code"],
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
  source === null ? "Plain link" : (names.get(source) ?? source);

export const taggedUrl = (url: string, source: string) => `${url}?${SOURCE_PARAM}=${source}`;
