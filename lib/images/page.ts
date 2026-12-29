import { escapeHtml } from "@/lib/links/visitor-page";
import type { OpenImage } from "@/lib/images/view";

/** One small HTML answer without scripts to load, so the picture can start at once. */
export function imageHtml(id: string, { title, width, height, code }: OpenImage): string {
  const name = title ? escapeHtml(title) : "Shared image";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, noimageindex">
<title>${name} | TapTrail</title>
<script>try{const t=localStorage.getItem("theme");if(t==="light"||t==="dark")document.documentElement.className=t}catch{}</script>
<style>
:root{color-scheme:light;--bg:#fff;--fg:#171717;--soft:#5c5c5c;--ring:#14704b}
@media (prefers-color-scheme:dark){:root:not(.light){color-scheme:dark;--bg:#0a0a0a;--fg:#f5f5f5;--soft:#a3a3a3;--ring:#7fd1ab}}
:root.dark{color-scheme:dark;--bg:#0a0a0a;--fg:#f5f5f5;--soft:#a3a3a3;--ring:#7fd1ab}
*{box-sizing:border-box}
body{margin:0;min-height:100dvh;display:grid;grid-template-rows:auto 1fr auto;justify-items:center;gap:1rem;padding:1rem;background:var(--bg);color:var(--fg);font:1.0625rem/1.5 "Hanken Grotesk","Segoe UI",system-ui,sans-serif}
main{display:grid;align-content:center;justify-items:center;gap:1rem;width:100%}
h1{margin:0;max-width:40rem;font-size:clamp(1.25rem,5vw,1.75rem);line-height:1.2;text-align:center;overflow-wrap:anywhere}
img{display:block;width:min(100%,${width}px,calc(78dvh*${width}/${height}));height:auto;aspect-ratio:${width}/${height};border-radius:1.25rem;background:rgb(128 128 128/.16)}
a{color:inherit;border-radius:4px}
a:focus-visible{outline:3px solid var(--ring);outline-offset:3px}
.brand{display:inline-flex;align-items:center;gap:.625rem;min-height:2.75rem;font-weight:600;text-decoration:none}
.brand svg{width:1.75rem;height:1.75rem}
.report{display:inline-flex;align-items:center;min-height:2.75rem;color:var(--soft);font-size:1rem}
</style>
</head>
<body><header><a class="brand" href="/"><svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="7" fill="#17513b"/><rect x="7" y="12.5" width="8" height="14" rx="2" fill="#fff"/><rect x="17" y="5.5" width="8" height="14" rx="2" fill="#f2b705"/></svg>TapTrail</a></header><main>${title ? `<h1>${name}</h1>` : ""}<img src="/i/${id}/image" alt="${name}" width="${width}" height="${height}" fetchpriority="high" onerror="this.hidden=true;this.nextElementSibling.hidden=false"><p role="alert" hidden>This picture could not be loaded. Try again in a few minutes.</p></main><a class="report" href="/report?link=${encodeURIComponent(code)}">Report this image</a></body>
</html>`;
}
