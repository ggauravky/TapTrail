import { inkOn, mix, softer } from "@/lib/bio/colors";
import type { Backdrop, CardKind, Cover, Focus, Palette, PictureLook, Size, Theme } from "@/lib/bio/design";
import { iconSvg, type IconName } from "@/lib/bio/icons";
import { PICTURE_WIDTHS } from "@/lib/bio/limits";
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
  /** Only of a picture card, where `title` says what it shows and `text` is written on it. */
  look?: PictureLook;
  /** Belongs in the row of icons under the name. */
  top?: boolean;
  /** Stands out from the others. */
  lit?: boolean;
  /** Only of a gallery: its pictures, each as a picture card. */
  pictures?: ViewCard[];
  expiresAt?: string | null;
};

/** What the page shows. The editor draws with the same lines, so the two cannot differ. */
export type BioView = {
  name: string;
  title: string | null;
  about: string | null;
  /** Address of the photo. */
  photo: string | null;
  /** With the address of its picture. */
  cover: Cover | null;
  /** The same for the picture behind the page. */
  backdrop: Backdrop | null;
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
  elegant: 'Didot,"Bodoni 72","Bodoni MT","Playfair Display","Noto Serif Display","Times New Roman",serif',
  hand: '"Bradley Hand","Segoe Print","Chalkboard SE","Comic Neue","Dancing Script",cursive',
  heavy: '"Avenir Next Heavy","Arial Black","Segoe UI Black","Roboto Black",system-ui,sans-serif',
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
    `--glass:${card}a6`, `--firm:${card}d9`, `--shade:${theme.shadow === "hard" ? text : `${mix(text, "#000000", 0.5)}${dark ? "66" : "24"}`}`,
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
export const themeClass = (theme: Theme, onPicture = false) => `bio ${onPicture ? "on-pic" : `bg-${theme.background}`} pf-${theme.portrait} sh-${theme.shadow} bt-${theme.button} al-${theme.align}`;

/** Everything hangs on .bio, so it changes nothing else on the editor's page. */
export const BIO_STYLE = `.bio{position:relative;isolation:isolate;--ring:var(--fg);background:var(--bg);color:var(--fg);font:1.0625rem/1.5 var(--font)}
.bio.bg-fade{background:linear-gradient(160deg,var(--bg),var(--bg2)) no-repeat var(--bg);background-size:100% 100%}
.bio.bg-dots{background:radial-gradient(var(--bg2) 1.5px,transparent 1.6px) 0 0/22px 22px var(--bg)}
.bio.bg-lines{background:repeating-linear-gradient(transparent 0 31px,var(--bg2) 31px 32px) var(--bg)}
.bio *{box-sizing:border-box}
.bio .page{display:block;width:100%;max-width:36rem;margin:0 auto;--pad:1rem;padding:2.5rem var(--pad) 1.5rem}
.bio .who{display:grid;justify-items:center;text-align:center}
.bio.al-left .who{justify-items:start;text-align:left}
.bio .photo{display:grid;place-items:center;width:6.5rem;height:6.5rem;margin-bottom:1rem;border-radius:50%;object-fit:cover;background:var(--accent);color:var(--on);font-size:2.5rem;font-weight:600}
.bio h1{margin:0;max-width:100%;font-size:1.75rem;line-height:1.15;letter-spacing:-.02em;font-weight:700;overflow-wrap:anywhere;text-wrap:balance}
.bio .who p{margin:.25rem 0 0;max-width:100%;color:var(--soft);overflow-wrap:anywhere}
.bio .who .about{margin-top:.75rem;max-width:44ch;color:var(--fg);text-wrap:pretty}
.bio.pf-soft .photo{border-radius:1.5rem}
.bio.pf-square .photo{border-radius:0}
.bio.pf-arch .photo{height:8rem;border-radius:3.25rem 3.25rem .75rem .75rem}
.bio .above{margin-top:-2.5rem}
.bio .above .back{display:block;width:calc(100% + 2*var(--pad));max-width:none;aspect-ratio:5/2;margin:0 calc(-1*var(--pad));border-radius:0 0 var(--radius) var(--radius);object-fit:cover;background:var(--tint)}
.bio .above .photo{position:relative;margin-top:-3.25rem;border:4px solid var(--bg)}
.bio .behind{position:relative;display:grid;align-content:end;min-height:20rem;margin:-2.5rem calc(-1*var(--pad)) 0;padding:3rem var(--pad) 1.5rem;border-radius:0 0 var(--radius) var(--radius);overflow:hidden;background:#333;color:#fff}
.bio .behind .back{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.bio .behind:after{content:"";position:absolute;inset:0;background:linear-gradient(rgba(0,0,0,.1),rgba(0,0,0,.62) 9.5rem,rgba(0,0,0,.72))}
.bio .behind>:not(.back){position:relative;z-index:1}
.bio .top.behind .who p{color:#fff}
.bio ul.icons{display:flex;flex-wrap:wrap;justify-content:center;gap:.5rem;margin:1rem 0 0}
.bio.al-left ul.icons{justify-content:flex-start}
.bio .dot{display:grid;place-items:center;width:2.75rem;height:2.75rem;border:1px solid var(--line);border-radius:min(var(--radius),50%);overflow:hidden;background:var(--card);color:var(--fg)}
.bio .dot svg{width:1.375rem;height:1.375rem}
.bio .dot img{width:100%;height:100%;object-fit:cover}
.bio.bt-outline .dot{background:transparent;border:2px solid var(--fg)}
.bio.bt-solid .dot{background:var(--accent);border-color:var(--accent);color:var(--on)}
.bio .top.behind .dot{background:rgba(0,0,0,.4);border:1px solid rgba(255,255,255,.65);color:#fff}
.bio a.dot:hover{box-shadow:0 0 0 2px currentColor}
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
.bio .pic .box{flex-direction:column;align-items:flex-start;justify-content:flex-start;padding:0;overflow:hidden}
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
.bio a:focus-visible,.bio .strip:focus-visible{outline:3px solid var(--ring);outline-offset:3px;border-radius:var(--radius)}
.bio .head h2{margin:1rem 0 0;font-size:1.25rem;line-height:1.25;font-weight:700;overflow-wrap:anywhere}
.bio.al-center .head h2{text-align:center}
.bio .text p{margin:0;max-width:100%;white-space:pre-line;overflow-wrap:anywhere;text-wrap:pretty}
.bio .top.behind a:focus-visible{outline-color:#fff}
.bio .image .box{display:grid;grid-template:1fr/minmax(0,1fr);gap:0;min-height:0;padding:0;overflow:hidden;border-radius:var(--radius)}
.bio .image img,.bio .image .blank{grid-area:1/1;display:block;width:100%;height:100%;aspect-ratio:1;object-fit:cover;background:var(--tint)}
.bio .image.as-wide img,.bio .image.as-wide .blank,.bio .image.as-original .blank{aspect-ratio:2}
.bio .image.as-tall img,.bio .image.as-tall .blank{aspect-ratio:4/5}
.bio .image.as-original img{aspect-ratio:auto}
.bio .image .box .cap{grid-area:1/1;align-self:end;padding:3.25rem .875rem .75rem;background:linear-gradient(transparent,rgba(0,0,0,.66) 2.75rem);color:#fff}
.bio .image .cap b{font-size:1.125rem;line-height:1.25}
.bio .image.large .cap b{font-size:1.375rem}
.bio .image.small .cap b{font-size:1rem}
.bio .image .cap small{color:inherit}
.bio .image.under .box{grid-template-rows:1fr auto;background:var(--card);border-color:var(--line)}
.bio.bt-outline .image.under .box{background:transparent;border-color:var(--fg)}
.bio .image.under .box .cap{grid-area:2/1;padding:.75rem .875rem;background:none;color:var(--fg)}
.bio .image.large{margin-inline:calc(-1*var(--pad))}
.bio .image.large .box{border-width:0;border-radius:0}
.bio ul.strip{display:flex;gap:var(--gap);margin:-6px -6px 0;padding:6px 6px .5rem;scroll-padding-inline:6px;overflow-x:auto;overscroll-behavior-x:contain;scroll-snap-type:x mandatory;scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--ring) 45%,transparent) transparent}
.bio .strip>.c{flex:0 0 min(78%,17rem);scroll-snap-align:start}
.bio .strip>.as-wide{flex-basis:88%}
.bio .strip>.c:only-child{flex-basis:100%}
.bio .gallery.large{margin-inline:calc(-1*var(--pad))}
.bio .gallery.large .strip{padding-inline:var(--pad);scroll-padding-inline:var(--pad);margin-inline:0}
.bio .gallery .blank{display:block;aspect-ratio:2;border-radius:var(--radius);background:var(--tint)}
.bio .lit{position:relative}
.bio .lit:after{content:"";position:absolute;inset:0;border-radius:var(--radius);box-shadow:0 0 0 2px var(--bg),0 0 0 4px var(--accent);pointer-events:none}
.bio .lit.image.large:after{border-radius:0}
@keyframes bio-lit{from{box-shadow:0 0 0 2px var(--bg),0 0 0 4px var(--accent),0 0 0 4px var(--accent)}to{box-shadow:0 0 0 2px var(--bg),0 0 0 4px var(--accent),0 0 0 1.125rem transparent}}
@media (prefers-reduced-motion:no-preference){.bio .lit:after{animation:bio-lit 1.4s ease-out .8s 2}}
.bio.on-pic{--ring:#fff;background:#222}
.bio .backdrop{position:absolute;inset:0;z-index:-1;overflow:hidden;overflow:clip}
.bio .backdrop img{position:sticky;top:0;display:block;width:100%;height:var(--view,100lvh);max-height:100%;object-fit:cover}
.bio .backdrop:after{content:"";position:absolute;inset:0;background:#000;opacity:var(--dim)}
.bio.on-pic .who,.bio.on-pic .head,.bio.on-pic .none,.bio.on-pic footer,.bio.on-pic .add{--fg:#fff;--soft:#fff;--tint:rgba(255,255,255,.15);color:#fff}
.bio.on-pic .who p{color:#fff}
.bio.on-pic .above .photo{border-color:#fff}
.bio.on-pic.bt-outline .dot,.bio.on-pic.bt-outline .c:not(.featured){--fg:#fff;--soft:#fff}
.bio.on-pic.bt-glass .box{--glass:var(--firm)}
.bio .none{margin:2rem 0 0;color:var(--soft);text-align:center}
.bio footer{display:flex;flex-wrap:wrap;justify-content:center;gap:0 1.5rem;padding:0 1rem 1.5rem}
.bio footer a{display:inline-flex;align-items:center;gap:.5rem;min-height:2.75rem;color:var(--soft);font-size:1rem}
.bio footer .brand{color:var(--fg);font-weight:600;text-decoration:none}
.bio footer svg{width:1.5rem;height:1.5rem}
@media (max-width:22rem){.bio .page{--pad:.75rem}.bio .small:not(.image) .box{padding:.75rem}}
@media print{.bio{background:#fff}}`;

const picture = (src: string, size: [number, number], name: string, alt = "") =>
  `<img class="${name}" src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" width="${size[0]}" height="${size[1]}" loading="lazy" decoding="async">`;

/** Where a cut picture is held. The numbers were checked: see design-schema.ts. */
const held = ({ x, y }: Focus) => (x === 50 && y === 50 ? "" : `object-position:${Number(x)}% ${Number(y)}%`);

/** A large picture, in as few bytes as the screen needs. `share` is its part of the page's width. */
function photoTag(src: string, { name, alt, style, share, first = false }: { name?: string; alt: string; style: string; /** "all" is the whole screen. */ share: 1 | 2 | "all"; first?: boolean }): string {
  const at = (width: number) => escapeHtml(`${src}?w=${width}`);
  return `<img${name ? ` class="${name}"` : ""} src="${at(1280)}" srcset="${PICTURE_WIDTHS.map((width) => `${at(width)} ${width}w`).join(",")}" sizes="${share === "all" ? "100vw" : `(max-width:36rem) ${100 / share}vw,${36 / share}rem`}" alt="${escapeHtml(alt)}"${style ? ` style="${style}"` : ""} ${first ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
}

const onPicture = ({ text, look }: Pick<ViewCard, "text" | "look">) => text !== "" && look?.words !== "none";

/** Classes of the place that a card takes. The editor puts them on its own element. */
export const cardClass = (card: Pick<ViewCard, "kind" | "size" | "image" | "text" | "look">) => {
  const { kind, size, image, look } = card;
  if (kind === "image") return `c image ${size} as-${look?.shape ?? "square"}${look?.words === "under" && onPicture(card) ? " under" : ""}`;
  if (kind === "gallery") return `c gallery ${size}`;
  const linked = kind === "link" || kind === "featured" || kind === "social";
  return ["c", kind === "heading" ? "head" : kind, kind === "heading" ? "wide" : size, linked && "linked", linked && image && (size === "large" || kind === "featured") && "pic"]
    .filter(Boolean)
    .join(" ");
};

/** The inside of a card. Every text in it was typed by somebody, so all of it goes through escapeHtml(). */
export function cardHtml(card: ViewCard): string {
  const { kind, size, title, text, icon, image, code, locked, clicks, look } = card;
  if (kind === "heading") return `<h2 dir="auto">${escapeHtml(title)}</h2>`;
  if (kind === "text") return `<div class="box"><p dir="auto">${escapeHtml(text)}</p></div>`;
  if (kind === "gallery") {
    const { pictures = [] } = card;
    // Without links in it, a keyboard could not reach the pictures that are out of view.
    return pictures.length === 0
      ? '<span class="blank"></span>'
      : `<ul class="strip" tabindex="0" aria-label="${pictures.length} pictures in a row">${pictures.map((one) => `<li class="${cardClass(one)}">${cardHtml(one)}</li>`).join("")}</ul>`;
  }
  const box = (inside: string) =>
    code ? `<a class="box" href="${escapeHtml(taggedUrl(`/${code}`, BIO_SOURCE))}">${inside}</a>` : `<div class="box">${inside}</div>`;
  if (kind === "image") {
    const shown = onPicture(card);
    // A reader says the words once, and a link always has a name.
    const alt = shown && (!title || title === text) ? "" : title || text || (code ? "Picture" : "");
    const style = [look && held(look), look?.shape === "original" && look.ratio ? `aspect-ratio:${Number(look.ratio)}` : ""].filter(Boolean).join(";");
    return box(
      `${image ? photoTag(image, { alt, style, share: size === "small" ? 2 : 1 }) : '<span class="blank"></span>'}${
        shown ? `<span class="cap"><b dir="auto">${escapeHtml(text)}</b>${locked && code ? "<small>Needs a password</small>" : ""}</span>` : ""
      }`,
    );
  }
  const mark = !image
    ? icon ? `<i class="ic">${iconSvg(icon)}</i>` : ""
    : size === "large" || kind === "featured" ? picture(image, [800, 450], "cover") : picture(image, [80, 80], "ic");
  const count = clicks === null ? "" : `<span class="count">${number.format(clicks)} ${clicks === 1 ? "click" : "clicks"}</span>`;
  return box(`${mark}<span><b dir="auto">${escapeHtml(title)}</b>${text ? `<small dir="auto">${escapeHtml(text)}</small>` : ""}</span>${count}`);
}

/** A profile as a small icon. Its name is only read aloud, or shown by a mouse that rests on it. */
export function iconHtml({ title, icon, image, code }: ViewCard): string {
  const inside = image ? `<img src="${escapeHtml(image)}?w=480" alt="" width="44" height="44" decoding="async">` : iconSvg(icon ?? "link");
  const name = escapeHtml(title);
  return code ? `<a class="dot" href="${escapeHtml(taggedUrl(`/${code}`, BIO_SOURCE))}" title="${name}" aria-label="${name}">${inside}</a>` : `<span class="dot" title="${name}">${inside}</span>`;
}

/** The top of the page: the large picture, then who it is, then the icons. */
export const topClass = (cover: Cover | null) => (cover ? `top ${cover.look}` : "top");
export const coverHtml = (cover: Cover | null) => (cover ? photoTag(cover.image, { name: "back", alt: "", style: held(cover), share: 1, first: true }) : "");

/** The picture behind the page. It stays in place while the cards move over it. */
export const backdropHtml = (backdrop: Backdrop | null) =>
  backdrop ? `<div class="backdrop" style="--dim:${Number(backdrop.dim) / 100}">${photoTag(backdrop.image, { alt: "", style: held(backdrop), share: "all", first: true })}</div>` : "";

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
  const icons = view.cards.filter((card) => card.top).map((card) => `<li>${iconHtml(card)}</li>`);
  const cards = view.cards.filter((card) => !card.top).map((card) => `<li class="${cardClass(card)}${card.lit ? " lit" : ""}">${cardHtml(card)}</li>`);
  return `${backdropHtml(view.backdrop)}<${main} class="page"><div class="${topClass(view.cover)}">${coverHtml(view.cover)}${whoHtml(view)}${icons.length > 0 ? `<ul class="icons">${icons.join("")}</ul>` : ""}</div>${
    cards.length > 0 ? `<ul>${cards.join("")}</ul>` : icons.length > 0 ? "" : `<p class="none">No links here yet.</p>`
  }</${main}><footer><a class="brand" href="/">${WHO_LOGO}TapTrail</a><a href="/report?link=${encodeURIComponent(`@${view.name}`)}">Report this page</a></footer>`;
}
