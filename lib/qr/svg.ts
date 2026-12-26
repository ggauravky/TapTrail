import { MARGIN, type Drawing, type Paint } from "@/lib/qr/draw";

const stops = ([from, to]: [string, string]) =>
  `<stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/>`;

function gradient(paint: Exclude<Paint, string>, id: string): string {
  if ("line" in paint) {
    const [x1, y1, x2, y2] = paint.line;
    return `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops(paint.from)}</linearGradient>`;
  }
  const [x, y, r] = paint.circle;
  return `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${x}" cy="${y}" r="${r}">${stops(paint.from)}</radialGradient>`;
}

/** `logo` is a data address, so the file works on its own. `pixels` is the size programs show it in. */
export function toSvg({ size, background, shapes, logo: area }: Drawing, logo: string | null, pixels = 1024): string {
  const defs = shapes.map(({ paint }, index) => (typeof paint === "string" ? "" : gradient(paint, `g${index}`))).join("");
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${pixels}" height="${pixels}" viewBox="0 0 ${size} ${size}">`,
    defs && `<defs>${defs}</defs>`,
    background && `<path fill="${background}" d="M0 0H${size}V${size}H0Z"/>`,
    `<g transform="translate(${MARGIN} ${MARGIN})" fill-rule="evenodd">`,
    ...shapes.map(({ d, paint }, index) => `<path fill="${typeof paint === "string" ? paint : `url(#g${index})`}" d="${d}"/>`),
    logo && area && `<image href="${logo}" x="${area.x}" y="${area.y}" width="${area.width}" height="${area.height}"/>`,
    "</g></svg>",
  ]
    .filter(Boolean)
    .join("");
}
