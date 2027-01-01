import { inkOn, mix, softer } from "@/lib/bio/colors";
import type { CardKind, Palette, Size, Theme } from "@/lib/bio/design";
import { iconSvg, type IconName } from "@/lib/bio/icons";
import { escapeHtml } from "@/lib/escape-html";
import { BIO_SOURCE, taggedUrl } from "@/lib/links/source";

/** One card with everything a visitor gets. Nothing in it says more than the page shows. */
export type ViewCard = {
  kind: CardKind;
  size: Size;
  title: string;
  /** The smaller line of a link, or the words of a text card. */
  text: string;
  icon: IconName | null;
  /** Address of its picture. */
  image: string | null;
  /** Name of its short link. */
  code: string | null;
  locked: boolean;
  clicks: number | null;
};

/** What the page shows. The editor draws with the same lines, so the two cannot differ. */
export type BioView = {
  name: string;
  title: string | null;
  about: string | null;
  /** Address of the photo. */
  photo: string | null;
  theme: Theme;
  cards: ViewCard[];
};

const number = new Intl.NumberFormat("en");

const fonts: Record<Theme["font"], string> = {
  sans: '"Hanken Grotesk","Segoe UI",system-ui,-apple-system,Roboto,sans-serif',
  rounded: 'ui-rounded,"SF Pro Rounded","Hiragino Maru Gothic ProN","Nunito","Quicksand","Trebuchet MS",system-ui,sans-serif',
  serif: '"Iowan Old Style","Palatino Linotype",Palatino,"Noto Serif",Georgia,serif',
  slab: 'Rockwell,"Rockwell Nova","Roboto Slab","Noto Serif","Courier New",serif',
  mono: 'ui-monospace,"Cascadia Code","SF Mono",Menlo,Consolas,"Roboto Mono",monospace',
  narrow: '"Arial Narrow","Roboto Condensed","Helvetica Neue Condensed","Avenir Next Condensed","Franklin Gothic Medium",system-ui,sans-serif',
};
const radius: Record<Theme["shape"], string> = { square: "0px", soft: ".625rem", round: "1.125rem", pill: "2rem" };
const gaps: Record<Theme["spacing"], string> = { tight: ".5rem", normal: ".75rem", airy: "1.25rem" };

/** The colours as they are set on the page. Every value is checked before it is stored: see design-schema.ts. */
function colours(theme: Theme, { bg, bg2, card, text, accent }: Palette, dark: boolean): string {
  const faint = [bg, card, ...(theme.background === "fade" ? [bg2] : [])];
  const on = inkOn(accent);
  return [
    `color-scheme:${dark ? "dark" : "light"}`, `--bg:${bg}`, `--bg2:${bg2}`, `--card:${card}`, `--fg:${text}`, `--soft:${softer(text, faint)}`,
    `--line:${mix(card, text, 0.16)}`, `--accent:${accent}`, `--on:${on}`, `--tint:${mix(card, accent, 0.12)}`,
    `--glass:${card}a6`, `--shade:${theme.shadow === "hard" ? text : `${mix(text, "#000000", 0.5)}${dark ? "66" : "24"}`}`,
  ].join(";");
}

/** Colours and measures of a theme, for everything inside `scope`. */
export function themeCss(theme: Theme, scope = ".bio"): string {
  const light = colours(theme, theme.light, false);
  const dark = colours(theme, theme.dark, true);
  const look = `--font:${fonts[theme.font]};--radius:${radius[theme.shape]};--gap:${gaps[theme.spacing]}`;
  if (theme.mode !== "auto") return `${scope}{${look};${theme.mode === "dark" ? dark : light}}`;
  return `${scope}{${look};${light}}
@media (prefers-color-scheme:dark){:root:not(.light) ${scope}{${dark}}}
:root.dark ${scope}{${dark}}`;
}

/** For the element with the class "bio". */
export const themeClass = (theme: Theme) => `bio bg-${theme.background} sh-${theme.shadow} bt-${theme.button} al-${theme.align}`;

/** Everything hangs on .bio, so it changes nothing else on the editor's page. */
export const BIO_STYLE = `.bio{background:var(--bg);color:var(--fg);font:1.0625rem/1.5 var(--font)}
.bio.bg-fade{background:linear-gradient(160deg,var(--bg),var(--bg2)) no-repeat var(--bg);background-size:100% 100%}
.bio.bg-dots{background:radial-gradient(var(--bg2) 1.5px,transparent 1.6px) 0 0/22px 22px var(--bg)}
.bio.bg-lines{background:repeating-linear-gradient(transparent 0 31px,var(--bg2) 31px 32px) var(--bg)}
.bio *{box-sizing:border-box}
.bio .page{display:block;width:100%;max-width:36rem;margin:0 auto;padding:2.5rem 1rem 1.5rem}
.bio .who{display:grid;justify-items:center;text-align:center}
.bio.al-left .who{justify-items:start;text-align:left}
.bio .photo{display:grid;place-items:center;width:6.5rem;height:6.5rem;margin-bottom:1rem;border-radius:50%;object-fit:cover;background:var(--accent);color:var(--on);font-size:2.5rem;font-weight:600}
.bio h1{margin:0;max-width:100%;font-size:1.75rem;line-height:1.15;letter-spacing:-.02em;font-weight:700;overflow-wrap:anywhere;text-wrap:balance}
.bio .who p{margin:.25rem 0 0;max-width:100%;color:var(--soft);overflow-wrap:anywhere}
.bio .who .about{margin-top:.75rem;max-width:44ch;color:var(--fg);text-wrap:pretty}
.bio ul{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--gap);margin:2rem 0 0;padding:0;list-style:none}
.bio .c{display:grid;min-width:0;grid-column:span 2}
.bio .c.small{grid-column:span 1}
.bio .box{position:relative;display:flex;align-items:center;gap:.875rem;min-width:0;min-height:4rem;padding:.75rem 1.125rem;border:1px solid transparent;border-radius:var(--radius);color:var(--fg);text-decoration:none}
.bio .box>span{min-width:0;flex:1}
.bio .box b{display:block;font-weight:600;overflow-wrap:anywhere}
.bio .box small{display:block;color:var(--soft);font-size:.9375rem;line-height:1.35;overflow-wrap:anywhere}
.bio .box .count{flex:none;color:var(--soft);font-size:.9375rem;font-variant-numeric:tabular-nums}
.bio .ic{flex:none;display:grid;place-items:center;width:2.5rem;height:2.5rem;border-radius:min(var(--radius),.75rem);background:var(--tint);color:var(--fg);object-fit:cover}
.bio .ic svg{width:1.375rem;height:1.375rem}
.bio .small .box,.bio .large .box{flex-direction:column;align-items:flex-start;justify-content:space-between;padding:1rem}
.bio .small .box{min-height:8.5rem}
.bio .large .box{min-height:13rem}
.bio .small .box>span,.bio .large .box>span{flex:none;max-width:100%}
.bio .large .box b{font-size:1.375rem;line-height:1.2}
.bio .pic .box{justify-content:flex-start;padding:0;overflow:hidden}
.bio .pic .cover{display:block;width:100%;aspect-ratio:16/9;object-fit:cover;background:var(--tint)}
.bio .pic .box>span{padding:0 1rem}
.bio .pic .box>span:last-child{padding-bottom:1rem}
.bio .linked .box,.bio .text .box{background:var(--card);border-color:var(--line)}
.bio.bt-outline .linked .box{background:transparent;border:2px solid var(--fg)}
.bio.bt-outline .text .box{background:transparent;border-color:var(--fg)}
.bio.bt-glass .linked .box,.bio.bt-glass .text .box{background:var(--glass);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px)}
.bio.bt-solid .linked .box,.bio .featured .box,.bio.bt-outline .featured .box,.bio.bt-glass .featured .box{background:var(--accent);border-color:var(--accent);color:var(--on)}
.bio.bt-solid .featured .box{background:var(--fg);border-color:var(--fg);color:var(--bg)}
.bio.bt-solid .linked .box small,.bio.bt-solid .linked .box .count,.bio .featured .box small,.bio .featured .box .count{color:inherit}
.bio.bt-solid .linked .ic,.bio .featured .ic{background:transparent;color:inherit}
.bio.bt-outline .box,.bio.bt-outline .who p{--soft:var(--fg)}
.bio.sh-soft .linked .box,.bio.sh-soft .text .box{box-shadow:0 1px 2px var(--shade),0 8px 20px -6px var(--shade)}
.bio.sh-hard .linked .box,.bio.sh-hard .text .box{border:2px solid var(--fg);box-shadow:4px 4px 0 var(--shade)}
.bio a.box:hover{text-decoration:underline;text-underline-offset:3px}
.bio a.box:active{transform:translateY(1px)}
.bio a:focus-visible{outline:3px solid var(--fg);outline-offset:3px;border-radius:var(--radius)}
.bio .head h2{margin:1rem 0 0;font-size:1.25rem;line-height:1.25;font-weight:700;overflow-wrap:anywhere}
.bio.al-center .head h2{text-align:center}
.bio .text p{margin:0;max-width:100%;white-space:pre-line;overflow-wrap:anywhere;text-wrap:pretty}
.bio .image .box{min-height:0;padding:0;overflow:hidden;border-radius:var(--radius)}
.bio .image img,.bio .image .blank{display:block;width:100%;height:100%;aspect-ratio:1;object-fit:cover;background:var(--tint)}
.bio .image.wide img,.bio .image.wide .blank{aspect-ratio:2}
.bio .none{margin:2rem 0 0;color:var(--soft);text-align:center}
.bio footer{display:flex;flex-wrap:wrap;justify-content:center;gap:0 1.5rem;padding:0 1rem 1.5rem}
.bio footer a{display:inline-flex;align-items:center;gap:.5rem;min-height:2.75rem;color:var(--soft);font-size:1rem}
.bio footer .brand{color:var(--fg);font-weight:600;text-decoration:none}
.bio footer svg{width:1.5rem;height:1.5rem}
@media (max-width:22rem){.bio .page{padding-inline:.75rem}.bio .small .box{padding:.75rem}}
@media print{.bio{background:#fff}}`;

const picture = (src: string, size: [number, number], name: string, alt = "") =>
  `<img class="${name}" src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" width="${size[0]}" height="${size[1]}" loading="lazy" decoding="async">`;

/** Classes of the place that a card takes. The editor puts them on its own element. */
export const cardClass = ({ kind, size, image }: Pick<ViewCard, "kind" | "size" | "image">) => {
  const linked = kind === "link" || kind === "featured" || kind === "social";
  return ["c", kind === "heading" ? "head" : kind, kind === "heading" ? "wide" : size, linked && "linked", linked && image && (size === "large" || kind === "featured") && "pic"]
    .filter(Boolean)
    .join(" ");
};

/** The inside of a card. Every text in it was typed by somebody, so all of it goes through escapeHtml(). */
export function cardHtml(card: ViewCard): string {
  const { kind, size, title, text, icon, image, code, clicks } = card;
  if (kind === "heading") return `<h2 dir="auto">${escapeHtml(title)}</h2>`;
  if (kind === "text") return `<div class="box"><p dir="auto">${escapeHtml(text)}</p></div>`;
  const box = (inside: string) =>
    code ? `<a class="box" href="${escapeHtml(taggedUrl(`/${code}`, BIO_SOURCE))}">${inside}</a>` : `<div class="box">${inside}</div>`;
  if (kind === "image") return box(image ? picture(image, size === "wide" ? [800, 400] : [800, 800], "", title) : '<span class="blank"></span>');
  const mark = !image
    ? icon ? `<i class="ic">${iconSvg(icon)}</i>` : ""
    : size === "large" || kind === "featured" ? picture(image, [800, 450], "cover") : picture(image, [80, 80], "ic");
  const count = clicks === null ? "" : `<span class="count">${number.format(clicks)} ${clicks === 1 ? "click" : "clicks"}</span>`;
  return box(`${mark}<span><b dir="auto">${escapeHtml(title)}</b>${text ? `<small dir="auto">${escapeHtml(text)}</small>` : ""}</span>${count}`);
}

export const WHO_LOGO =
  '<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="7" fill="#17513b"/><rect x="7" y="12.5" width="8" height="14" rx="2" fill="#fff"/><rect x="17" y="5.5" width="8" height="14" rx="2" fill="#f2b705"/></svg>';

/** Photo, name and text at the top. */
export function whoHtml({ name, title, about, photo }: Pick<BioView, "name" | "title" | "about" | "photo">): string {
  const shown = title || `@${name}`;
  return `<div class="who">${
    photo
      ? `<img class="photo" src="${escapeHtml(photo)}" alt="" width="104" height="104">`
      : `<div class="photo" aria-hidden="true">${escapeHtml(Array.from(shown.replace(/^@/, ""))[0]?.toUpperCase() ?? "")}</div>`
  }<h1 dir="auto">${escapeHtml(shown)}</h1>${title ? `<p>@${escapeHtml(name)}</p>` : ""}${about ? `<p class="about" dir="auto">${escapeHtml(about)}</p>` : ""}</div>`;
}

export function bioBody(view: BioView, preview = false): string {
  // The editor has a main part of its own.
  const main = preview ? "div" : "main";
  const cards = view.cards.map((card) => `<li class="${cardClass(card)}">${cardHtml(card)}</li>`);
  return `<${main} class="page">${whoHtml(view)}${
    cards.length > 0 ? `<ul>${cards.join("")}</ul>` : `<p class="none">No links here yet.</p>`
  }</${main}><footer><a class="brand" href="/">${WHO_LOGO}TapTrail</a><a href="/report?link=${encodeURIComponent(`@${view.name}`)}">Report this page</a></footer>`;
}
