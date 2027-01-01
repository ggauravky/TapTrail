import type { PublicPage } from "@/lib/bio/find";
import { bioPath } from "@/lib/bio/paths";
import { BIO_STYLE, bioBody } from "@/lib/bio/view";
import { escapeHtml } from "@/lib/escape-html";
import { THEME_SCRIPT } from "@/lib/security/policy";

/** One small HTML answer without scripts to load, as for shared images. */
export function bioHtml(page: PublicPage, appUrl: string): string {
  const { name, photo, items } = page;
  const title = escapeHtml(page.title ? `${page.title} (@${name})` : `@${name}`);
  const about = escapeHtml(page.about || `${items.length === 1 ? "One link" : `${items.length} links`} from @${name} on TapTrail.`);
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
${BIO_STYLE}
</style>
</head>
<body class="bio">${bioBody({ ...page, photo: photo && `/p/${name}/photo?v=${photo.id}` })}</body>
</html>`;
}
