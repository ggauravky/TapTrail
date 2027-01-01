import { withAddresses } from "@/lib/bio/cards";
import type { PublicPage } from "@/lib/bio/find";
import { bioPath } from "@/lib/bio/paths";
import { BIO_STYLE, bioBody, themeClass, themeCss } from "@/lib/bio/view";
import { escapeHtml } from "@/lib/escape-html";
import { THEME_SCRIPT } from "@/lib/security/policy";

/** Only for the owner. It sits above the page, so nothing of the page is covered. */
const ownerBar = `<nav class="own" aria-label="Your page"><span>This is your page</span><a href="/dashboard/bio">Edit</a><a href="?view=public">View as public</a></nav>`;
const OWNER_STYLE = `.own{position:sticky;top:0;z-index:1;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:0 1.25rem;padding:.25rem 1rem;background:#171717;color:#fff;font:1rem/1.4 "Segoe UI",system-ui,sans-serif}
.own a{display:inline-flex;align-items:center;min-height:2.75rem;color:#fff;font-weight:600;text-underline-offset:3px}
.own a:focus-visible{outline:3px solid #fff;outline-offset:-3px}`;

/** One small HTML answer without scripts to load, as for shared images. */
export function bioHtml(page: PublicPage, appUrl: string, owner = false): string {
  const { name, photo, cover, backdrop, cards, theme } = page;
  const links = cards.flatMap((card) => card.pictures ?? [card]).filter((card) => card.code).length;
  const image = (id: string) => `/p/${name}/image/${id}`;
  const title = escapeHtml(page.title ? `${page.title} (@${name})` : `@${name}`);
  const about = escapeHtml(page.about || `${links === 1 ? "One link" : `${links} links`} from @${name} on TapTrail.`);
  const at = (path: string) => escapeHtml(new URL(path, appUrl).href);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${title} | TapTrail</title>
<meta name="description" content="${about}">
<meta property="og:type" content="profile">
<meta property="og:site_name" content="TapTrail">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${about}">
<meta property="og:url" content="${at(bioPath(name))}">
<meta property="og:image" content="${at(`/p/${name}/card`)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<script>${THEME_SCRIPT}</script>
<style>
body{margin:0}
.bio{display:grid;grid-template-rows:1fr auto;min-height:100dvh}
${themeCss(theme)}
${BIO_STYLE}${owner ? `\n${OWNER_STYLE}` : ""}
</style>
</head>
<body>${owner ? ownerBar : ""}<div class="${themeClass(theme, backdrop !== null)}">${bioBody({
    ...page,
    photo: photo && `/p/${name}/photo?v=${photo}`,
    cover: cover && { ...cover, image: image(cover.image) },
    backdrop: backdrop && { ...backdrop, image: image(backdrop.image) },
    cards: cards.map((card) => withAddresses(card, image)),
  })}</div></body>
</html>`;
}
