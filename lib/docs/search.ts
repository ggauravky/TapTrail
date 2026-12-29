export type Entry = { path: string; title: string; topic: string; sections: { id: string; title: string; text: string }[] };
export type Hit = { href: string; page: string; heading: string; snippet: string; score: number };
/** Pieces of a text. The marked ones were searched for. */
export type Piece = { text: string; marked: boolean };

/** Keeps every character in its place, so a position fits the original text too. */
const plain = (text: string) => text.toLowerCase().replaceAll("’", "'").replaceAll(/[“”]/g, '"');
export const termsOf = (query: string) => [...new Set(plain(query).split(/\s+/).filter(Boolean))].slice(0, 8);

/** The start of a word counts double, so "link" is not lost behind "blink". */
function points(text: string, term: string) {
  let at = text.indexOf(term);
  if (at < 0) return 0;
  for (; at >= 0; at = text.indexOf(term, at + 1)) if (at === 0 || !/[\p{L}\p{N}]/u.test(text[at - 1])) return 2;
  return 1;
}

const LENGTH = 150;
function snippetOf(text: string, terms: string[]) {
  const low = plain(text);
  const found = terms.map((term) => low.indexOf(term)).filter((at) => at >= 0);
  let start = found.length > 0 ? Math.max(0, Math.min(...found) - 45) : 0;
  if (start > 0) start = text.indexOf(" ", start) + 1;
  let end = Math.min(text.length, start + LENGTH);
  if (end < text.length) end = Math.max(text.lastIndexOf(" ", end), start + 1);
  return `${start > 0 ? "…" : ""}${text.slice(start, end)}${end < text.length ? "…" : ""}`;
}

/** Every word must be found. At most three places of one page are shown. */
export function search(index: Entry[], query: string, limit = 12): Hit[] {
  const terms = termsOf(query);
  if (terms.length === 0) return [];
  const hits: Hit[] = [];
  for (const { path, title, topic, sections } of index) {
    const pageTitle = plain(`${title} ${topic}`);
    const inPage: Hit[] = [];
    for (const section of sections) {
      const heading = plain(section.title);
      const text = plain(section.text);
      let score = 0;
      let here = section.id === "";
      const all = terms.every((term) => {
        const inTitle = points(pageTitle, term);
        const inHeading = points(heading, term);
        const inText = points(text, term);
        if (inHeading + inText > 0) here = true;
        score += inTitle * (section.id === "" ? 5 : 1) + inHeading * 3 + inText;
        return inTitle + inHeading + inText > 0;
      });
      if (!all || !here) continue;
      inPage.push({
        href: section.id ? `${path}#${section.id}` : path,
        page: title,
        heading: section.title,
        snippet: snippetOf(section.text, terms),
        score,
      });
    }
    hits.push(...inPage.toSorted((a, b) => b.score - a.score).slice(0, 3));
  }
  return hits.toSorted((a, b) => b.score - a.score).slice(0, limit);
}

export function mark(text: string, query: string): Piece[] {
  const terms = termsOf(query).toSorted((a, b) => b.length - a.length);
  const low = plain(text);
  const pieces: Piece[] = [];
  let from = 0;
  for (let at = 0; at < text.length; ) {
    const term = terms.find((one) => low.startsWith(one, at));
    if (!term) {
      at += 1;
      continue;
    }
    if (at > from) pieces.push({ text: text.slice(from, at), marked: false });
    pieces.push({ text: text.slice(at, at + term.length), marked: true });
    at += term.length;
    from = at;
  }
  if (from < text.length) pieces.push({ text: text.slice(from), marked: false });
  return pieces;
}
