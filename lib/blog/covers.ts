import type { Post } from "@/lib/blog/posts";

type Colours = { back: string; line: string; soft: string; ink: string; trail: string; tint: string };

/** On a page the drawing follows the light or dark theme. */
export const themed: Colours = {
  back: "var(--card)",
  line: "var(--border)",
  soft: "var(--input)",
  ink: "var(--foreground)",
  trail: "var(--trail)",
  tint: "var(--trail-tint)",
};
/** For share images, which have no theme. */
export const light: Colours = { back: "#ffffff", line: "#e5e5e5", soft: "#8a8a8a", ink: "#171717", trail: "#14704b", tint: "#e6f3ec" };

/** Wider than the drawing, because the cover of an open post has room on both sides. */
const grid = ({ line }: Colours) =>
  Array.from({ length: 28 }, (_, at) => `<path d="M${40 + (at - 8) * 65} 0V450" stroke="${line}"/>`).join("") +
  Array.from({ length: 7 }, (_, at) => `<path d="M-520 ${30 + at * 65}H1320" stroke="${line}"/>`).join("");

/** Visits as bars. The hollow ones are machines, which are left out. */
function bars({ back, line, soft, ink, trail }: Colours): string {
  const heights: [height: number, counted: boolean][] = [
    [90, true], [150, false], [120, true], [175, true], [240, false], [140, true], [205, true], [110, false], [250, true],
  ];
  const drawn = heights.map(([height, counted], at) => {
    const place = `x="${121 + at * 64}" y="${355 - height}" width="40" height="${height}" rx="10"`;
    return counted
      ? `<rect ${place} fill="${trail}"/>`
      : `<rect ${place} fill="${back}" stroke="${soft}" stroke-width="3" stroke-dasharray="8 8"/>`;
  });
  return `<rect x="85" y="65" width="630" height="320" rx="28" fill="${back}" stroke="${line}" stroke-width="2"/>${drawn.join("")}<path d="M113 355H687" stroke="${ink}" stroke-width="4" stroke-linecap="round"/>`;
}

/** A message on the left becomes a short link on the right. */
const chat = ({ back, line, soft, ink, trail, tint }: Colours) => `
<path d="M345 225C410 225 400 285 465 285" fill="none" stroke="${trail}" stroke-width="5" stroke-linecap="round" stroke-dasharray="2 14"/>
<path d="M128 90H317a28 28 0 0 1 28 28V242a28 28 0 0 1-28 28H176l-42 38V270h-6a28 28 0 0 1-28-28V118a28 28 0 0 1 28-28Z" fill="${ink}"/>
<path d="M140 145H300M140 180H270M140 215H225" stroke="${back}" stroke-width="12" stroke-linecap="round"/>
<rect x="465" y="230" width="240" height="110" rx="28" fill="${back}" stroke="${line}" stroke-width="2"/>
<circle cx="520" cy="285" r="26" fill="${tint}"/>
<path d="M509 286l8 8 15-17" fill="none" stroke="${trail}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M566 272H668" stroke="${ink}" stroke-width="12" stroke-linecap="round"/><path d="M566 300H630" stroke="${soft}" stroke-width="8" stroke-linecap="round"/>`;

/** The short way over the cache, and the long way over the database. */
const path = ({ back, line, soft, ink, trail, tint }: Colours) => `
<path d="M150 270C150 80 650 80 650 270" fill="none" stroke="${soft}" stroke-width="4" stroke-linecap="round" stroke-dasharray="4 14"/>
<path d="M150 270H650" stroke="${trail}" stroke-width="8" stroke-linecap="round"/>
<path d="M352 105v48c0 12 21 22 48 22s48-10 48-22v-48" fill="${back}" stroke="${soft}" stroke-width="4"/><ellipse cx="400" cy="105" rx="48" ry="20" fill="${back}" stroke="${soft}" stroke-width="4"/>
<rect x="346" y="216" width="108" height="108" rx="28" fill="${tint}" stroke="${trail}" stroke-width="4"/>
<path d="M407 238l-27 36h20l-7 29 27-37h-20Z" fill="${trail}"/>
<circle cx="150" cy="270" r="34" fill="${back}" stroke="${line}" stroke-width="2"/><circle cx="150" cy="270" r="13" fill="${ink}"/>
<circle cx="650" cy="270" r="34" fill="${ink}"/><path d="M638 270h22m-9-9 9 9-9 9" fill="none" stroke="${back}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;

const drawings = { bars, chat, path } satisfies Record<Post["cover"], (colours: Colours) => string>;

export const COVER_SIZE = { width: 800, height: 450 };

/** The inside of an 800 by 450 SVG. */
export const drawCover = (cover: Post["cover"], colours: Colours) =>
  `<rect x="-520" width="1840" height="450" fill="${colours.back}"/>${grid(colours)}${drawings[cover](colours)}`;
