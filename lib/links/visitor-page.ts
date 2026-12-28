export type VisitorForm = {
  /** Without a password field the form is only a button. */
  password: boolean;
  button: string;
  error?: string;
  /** Host name of the site the visitor came from, kept until the form is sent. */
  from: string | null;
  /** Sent back with the form, so pressing the button twice counts once. */
  visitId: string;
};

/** A way on that the visitor chooses. */
export type VisitorLink = { href: string; label: string };

export const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

const formHtml = ({ password, button, error, from, visitId }: VisitorForm) => `<form method="post">
<input type="hidden" name="from" value="${escapeHtml(from ?? "")}">
<input type="hidden" name="visit" value="${escapeHtml(visitId)}">
${
  password
    ? `<label for="password">Password</label>
<input id="password" name="password" type="password" autocomplete="off" required autofocus maxlength="100"${error ? ' aria-invalid="true" aria-describedby="error"' : ""}>`
    : ""
}
${error ? `<p id="error" role="alert">${escapeHtml(error)}</p>` : ""}
<button>${escapeHtml(button)}</button>
</form>`;

/** Plain HTML because route handlers cannot render a React page with a status. */
export function visitorPage(title: string, text: string, next?: VisitorForm | VisitorLink): string {
  const form = next && "visitId" in next ? next : null;
  const way = next && "href" in next ? `<a class="way" href="${escapeHtml(next.href)}">${escapeHtml(next.label)}</a>` : "";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${title} | TapTrail</title>
<script>try{const t=localStorage.getItem("theme");if(t==="light"||t==="dark")document.documentElement.className=t}catch{}</script>
<style>
:root{color-scheme:light;--bg:#f2f5f3;--fg:#15201a;--sign:#17513b;--ring:#1c5a43}
@media (prefers-color-scheme:dark){:root:not(.light){color-scheme:dark;--bg:#101412;--fg:#e8eeea;--sign:#14402f;--ring:#86cfae}}
:root.dark{color-scheme:dark;--bg:#101412;--fg:#e8eeea;--sign:#14402f;--ring:#86cfae}
*{box-sizing:border-box}
body{margin:0;min-height:100dvh;display:grid;place-content:center;justify-items:center;gap:2rem;padding:2.5rem 1rem;background:var(--bg);color:var(--fg);font:1.125rem/1.6 Overpass,"Segoe UI",system-ui,sans-serif;text-align:center}
.brand{display:inline-flex;align-items:center;gap:.625rem;min-height:2.75rem;font-weight:700;color:inherit;text-decoration:none}
.brand svg{width:2rem;height:2rem}
.report{display:inline-flex;align-items:center;min-height:2.75rem;color:inherit;font-size:1rem}
main{width:min(36rem,calc(100vw - 2rem));padding:.5rem;border-radius:1rem;background:var(--sign);color:#fff}
main div{border:2px solid rgb(255 255 255/.85);border-radius:.5rem;padding:2.5rem 1.25rem}
h1{margin:0;font-size:clamp(2rem,6vw,2.5rem);line-height:1.1;letter-spacing:-.02em}
p{margin:.75rem 0 0}
form{display:grid;gap:.5rem;width:min(20rem,100%);margin:1.5rem auto 0;text-align:left}
label{font-weight:600}
input,button{width:100%;min-height:3rem;border-radius:.625rem;font:inherit}
input{border:2px solid #fff;padding:.25rem .875rem;background:#fff;color:#15201a}
button{margin-top:.5rem;padding:.35rem 1rem .15rem;border:0;background:#f2b705;color:#15201a;font-weight:700;cursor:pointer}
button:hover,.way:hover{background:#ffc61a}
.way{display:inline-flex;align-items:center;min-height:3rem;margin-top:1.5rem;padding:.35rem 1.25rem .15rem;border-radius:.625rem;background:#f2b705;color:#15201a;font-weight:700;text-decoration:none}
.way:focus-visible{outline-color:#fff}
#error{margin:0;font-weight:600}
input:focus-visible,button:focus-visible{outline:3px solid #fff;outline-offset:3px}
a:focus-visible{outline:3px solid var(--ring);outline-offset:3px;border-radius:4px}
</style>
</head>
<body><header><a class="brand" href="/"><svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="7" fill="#17513b"/><rect x="7" y="12.5" width="8" height="14" rx="2" fill="#fff"/><rect x="17" y="5.5" width="8" height="14" rx="2" fill="#f2b705"/></svg>TapTrail</a></header><main><div><h1>${title}</h1><p>${text}</p>${form ? formHtml(form) : way}</div></main>${form ? '<a class="report" href="/report">Report this link</a>' : ""}</body>
</html>`;
}
