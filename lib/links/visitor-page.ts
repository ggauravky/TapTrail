import { escapeHtml } from "@/lib/escape-html";
import { THEME_SCRIPT } from "@/lib/security/policy";

export { escapeHtml };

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

/** Why a link does not open at once: title and text. The landing page shows the same words. */
export const visitorTexts = {
  off: ["This trail ends here", "The address may be mistyped, or the link was turned off."],
  expired: ["This link has expired", "Its owner set a date for it to stop working. Ask them for a new link."],
  full: ["This link is used up", "It reached the number of visits its owner allowed. Ask them for a new link."],
  locked: ["This link is locked", "Enter the password you were given for it."],
} as const;
export const OPEN_LINK = "Open link";

/** A way on that the visitor chooses. */
export type VisitorLink = { href: string; label: string };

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
<script>${THEME_SCRIPT}</script>
<style>
:root{color-scheme:light;--bg:#fff;--card:#fff;--fg:#171717;--soft:#5c5c5c;--line:#e5e5e5;--field:#8a8a8a;--main:#171717;--on:#fff;--ring:#14704b}
@media (prefers-color-scheme:dark){:root:not(.light){color-scheme:dark;--bg:#0a0a0a;--card:#141414;--fg:#f5f5f5;--soft:#a3a3a3;--line:#292929;--field:#757575;--main:#f5f5f5;--on:#171717;--ring:#7fd1ab}}
:root.dark{color-scheme:dark;--bg:#0a0a0a;--card:#141414;--fg:#f5f5f5;--soft:#a3a3a3;--line:#292929;--field:#757575;--main:#f5f5f5;--on:#171717;--ring:#7fd1ab}
*{box-sizing:border-box}
body{margin:0;min-height:100dvh;display:grid;place-content:center;justify-items:center;gap:2rem;padding:2.5rem 1rem;background:var(--bg);color:var(--fg);font:1.125rem/1.6 "Hanken Grotesk","Segoe UI",system-ui,sans-serif;text-align:center}
.brand{display:inline-flex;align-items:center;gap:.625rem;min-height:2.75rem;font-weight:600;color:inherit;text-decoration:none}
.brand svg{width:2rem;height:2rem}
.report{display:inline-flex;align-items:center;min-height:2.75rem;color:var(--soft);font-size:1rem}
main{width:min(32rem,calc(100vw - 2rem));padding:2.5rem 1.5rem;border:1px solid var(--line);border-radius:1.75rem;background:var(--card);box-shadow:0 8px 24px -12px rgb(0 0 0/.14)}
h1{margin:0;font-size:clamp(1.75rem,6vw,2.25rem);line-height:1.12;letter-spacing:-.03em;font-weight:600;text-wrap:balance}
p{margin:.75rem 0 0;color:var(--soft);text-wrap:pretty}
form{display:grid;gap:.5rem;width:min(20rem,100%);margin:1.5rem auto 0;text-align:left}
label{font-weight:600}
input,button{width:100%;min-height:3rem;font:inherit}
input{border:1px solid var(--field);border-radius:.75rem;padding:.25rem .875rem;background:var(--bg);color:var(--fg)}
button{margin-top:.5rem;padding:.25rem 1.5rem;border:0;border-radius:99rem;background:var(--main);color:var(--on);font-weight:500;cursor:pointer}
button:hover,.way:hover{opacity:.85}
.way{display:inline-flex;align-items:center;min-height:3rem;margin-top:1.5rem;padding:.25rem 1.5rem;border-radius:99rem;background:var(--main);color:var(--on);font-weight:500;text-decoration:none}
#error{margin:0;color:var(--fg);font-weight:600}
input:focus-visible,button:focus-visible{outline:3px solid var(--ring);outline-offset:3px}
a:focus-visible{outline:3px solid var(--ring);outline-offset:3px}
.report:focus-visible,.brand:focus-visible{border-radius:4px}
</style>
</head>
<body><header><a class="brand" href="/"><svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="7" fill="#17513b"/><rect x="7" y="12.5" width="8" height="14" rx="2" fill="#fff"/><rect x="17" y="5.5" width="8" height="14" rx="2" fill="#f2b705"/></svg>TapTrail</a></header><main><div><h1>${title}</h1><p>${text}</p>${form ? formHtml(form) : way}</div></main>${form ? '<a class="report" href="/report">Report this link</a>' : ""}</body>
</html>`;
}
