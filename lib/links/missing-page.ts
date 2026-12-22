/** Plain HTML because route handlers cannot render a React page with a status. */
export function missingPage(title: string, text: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${title} | TapTrail</title>
<style>
:root{color-scheme:light dark;--bg:#f3f5f4;--fg:#1b2420;--soft:#55615b;--ring:#1f5c45}
@media (prefers-color-scheme:dark){:root{--bg:#181c1a;--fg:#e8edea;--soft:#9aa8a0;--ring:#7cc4a3}}
body{margin:0;background:var(--bg);color:var(--fg);font:1.125rem/1.6 Overpass,"Segoe UI",system-ui,sans-serif}
main{max-width:72rem;margin:auto;padding:1.25rem}
.brand{display:inline-flex;align-items:center;gap:.625rem;min-height:2.75rem;font-weight:600;color:inherit;text-decoration:none}
.brand i{width:.625rem;height:1.25rem;border:2px solid var(--soft);border-radius:2px;box-sizing:border-box}
h1{margin:4rem 0 0;font-size:clamp(2rem,6vw,2.75rem);line-height:1.1;letter-spacing:-.02em}
p{max-width:52ch;color:var(--soft)}
a:focus-visible{outline:3px solid var(--ring);outline-offset:3px;border-radius:4px}
</style>
</head>
<body><main><a class="brand" href="/"><i></i>TapTrail</a><h1>${title}</h1><p>${text}</p></main></body>
</html>`;
}
