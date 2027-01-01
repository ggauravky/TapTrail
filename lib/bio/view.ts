import { escapeHtml } from "@/lib/escape-html";
import { BIO_SOURCE, taggedUrl } from "@/lib/links/source";

/** What the page shows. The editor draws its preview with the same lines, so the two cannot differ. */
export type BioView = {
  name: string;
  title: string | null;
  about: string | null;
  /** Address of the photo. */
  photo: string | null;
  items: { code: string; title: string; host: string | null; locked: boolean; image: boolean; clicks: number | null }[];
};

const number = new Intl.NumberFormat("en");

const light = "color-scheme:light;--bg:#fff;--card:#fff;--fg:#171717;--soft:#5c5c5c;--line:#dcdcdc;--tint:#e3f1ea;--ring:#14704b";
const dark = "color-scheme:dark;--bg:#0a0a0a;--card:#141414;--fg:#f5f5f5;--soft:#a3a3a3;--line:#333;--tint:#143325;--ring:#7fd1ab";

/** Everything hangs on .bio, so it changes nothing else on the editor's page. */
export const BIO_STYLE = `.bio{${light};background:var(--bg);color:var(--fg);font:1.0625rem/1.5 "Hanken Grotesk","Segoe UI",system-ui,sans-serif}
@media (prefers-color-scheme:dark){:root:not(.light) .bio{${dark}}}
:root.dark .bio{${dark}}
.bio *{box-sizing:border-box}
.bio .page{display:block;width:100%;max-width:36rem;margin:0 auto;padding:2.5rem 1rem 1.5rem}
.bio .who{display:grid;justify-items:center;text-align:center}
.bio .photo{display:grid;place-items:center;width:6.5rem;height:6.5rem;margin-bottom:1rem;border-radius:50%;object-fit:cover;background:var(--tint);color:var(--ring);font-size:2.5rem;font-weight:600}
.bio h1{margin:0;max-width:100%;font-size:1.75rem;line-height:1.15;letter-spacing:-.025em;font-weight:600;overflow-wrap:anywhere;text-wrap:balance}
.bio .who p{margin:.25rem 0 0;max-width:100%;color:var(--soft);overflow-wrap:anywhere}
.bio .who .about{margin-top:.75rem;max-width:44ch;color:var(--fg);text-wrap:pretty}
.bio ul{display:grid;gap:.75rem;margin:2rem 0 0;padding:0;list-style:none}
.bio li a{display:flex;align-items:center;justify-content:space-between;gap:1rem;min-height:4rem;padding:.75rem 1.125rem;border:1px solid var(--line);border-radius:1rem;background:var(--card);color:var(--fg);text-decoration:none}
.bio li a:hover{border-color:var(--ring);background:var(--tint)}
.bio a:focus-visible{outline:3px solid var(--ring);outline-offset:3px;border-radius:1rem}
.bio li b{display:block;font-weight:600;overflow-wrap:anywhere}
.bio li span{min-width:0}
.bio li small{display:block;color:var(--soft);font-size:.9375rem;overflow-wrap:anywhere}
.bio li .count{flex:none;color:var(--soft);font-size:.9375rem;font-variant-numeric:tabular-nums}
.bio .none{margin:2rem 0 0;color:var(--soft);text-align:center}
.bio footer{display:flex;flex-wrap:wrap;justify-content:center;gap:0 1.5rem;padding:0 1rem 1.5rem}
.bio footer a{display:inline-flex;align-items:center;gap:.5rem;min-height:2.75rem;color:var(--soft);font-size:1rem}
.bio footer .brand{color:var(--fg);font-weight:600;text-decoration:none}
.bio footer svg{width:1.5rem;height:1.5rem}`;

const under = ({ title, locked, image, host }: BioView["items"][number]) => {
  const note = locked ? "Needs a password" : image ? "Picture" : (host?.replace(/^www\./, "") ?? "");
  return note === title ? "" : note;
};

/** Every text in it was typed by somebody, so all of it goes through escapeHtml(). */
export function bioBody({ name, title, about, photo, items }: BioView, preview = false): string {
  // The editor has a main part of its own.
  const main = preview ? "div" : "main";
  const shown = title || `@${name}`;
  const rows = items.map((item) => {
    const note = under(item);
    const count = item.clicks === null ? "" : `<span class="count">${number.format(item.clicks)} ${item.clicks === 1 ? "click" : "clicks"}</span>`;
    return `<li><a href="${escapeHtml(taggedUrl(`/${item.code}`, BIO_SOURCE))}"><span><b dir="auto">${escapeHtml(item.title)}</b>${note ? `<small>${escapeHtml(note)}</small>` : ""}</span>${count}</a></li>`;
  });
  return `<${main} class="page"><div class="who">${
    photo
      ? `<img class="photo" src="${escapeHtml(photo)}" alt="" width="104" height="104">`
      : `<div class="photo" aria-hidden="true">${escapeHtml(Array.from(shown.replace(/^@/, ""))[0]?.toUpperCase() ?? "")}</div>`
  }<h1 dir="auto">${escapeHtml(shown)}</h1>${title ? `<p>@${escapeHtml(name)}</p>` : ""}${about ? `<p class="about" dir="auto">${escapeHtml(about)}</p>` : ""}</div>${
    rows.length > 0 ? `<ul>${rows.join("")}</ul>` : `<p class="none">No links here yet.</p>`
  }</${main}><footer><a class="brand" href="/"><svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="7" fill="#17513b"/><rect x="7" y="12.5" width="8" height="14" rx="2" fill="#fff"/><rect x="17" y="5.5" width="8" height="14" rx="2" fill="#f2b705"/></svg>TapTrail</a><a href="/report?link=${encodeURIComponent(`@${name}`)}">Report this page</a></footer>`;
}
