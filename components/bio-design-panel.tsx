"use client";

import { Check, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { BackdropField, PictureColours } from "@/components/bio-backdrop";
import { Options, type Change } from "@/components/bio-parts";
import { ColorField } from "@/components/studio-parts";
import { Button } from "@/components/ui/button";
import { choices, contrastProblems, sameTheme, type Design, type Palette, type Theme } from "@/lib/bio/design";
import { findTemplate, templates } from "@/lib/bio/templates";
import { cardHtml, themeClass, themeCss, type ViewCard } from "@/lib/bio/view";
import { cn } from "cn";

const sample = (title: string, icon: ViewCard["icon"], more: Partial<ViewCard> = {}): ViewCard => ({
  kind: "link", size: "wide", title, text: "", icon, image: null, code: null, locked: false, clicks: null, ...more,
});
const SAMPLE = `<ul>${[
  `<li class="c wide featured linked">${cardHtml(sample("Newest video", "video", { kind: "featured" }))}</li>`,
  `<li class="c small link linked">${cardHtml(sample("Photos", "camera", { size: "small" }))}</li>`,
  `<li class="c small link linked">${cardHtml(sample("Music", "music", { size: "small" }))}</li>`,
].join("")}</ul>`;

/** Small pictures of every look, drawn with the real styles. Pressing one only tries it. */
export function Templates({ current, onTry }: { current: string; onTry: (theme: Theme) => void }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-2">
      {templates.map(({ id, name, text, theme }) => (
        <li key={id}>
          <style>{themeCss(theme, `.bio.tp-${id}`)}</style>
          <button
            type="button"
            aria-pressed={current === id}
            onClick={() => onTry(theme)}
            className="group block w-full cursor-pointer rounded-xl text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/60"
          >
            <span className={cn("relative block h-36 overflow-hidden rounded-xl border-2 border-border transition-colors group-hover:border-input", current === id && "border-trail group-hover:border-trail")}>
              <span inert className={cn(themeClass(theme), `tp-${id}`, "absolute inset-0 block")}>
                <span className="block w-[250%] origin-top-left scale-40 px-4 [&_ul]:mt-5!" dangerouslySetInnerHTML={{ __html: SAMPLE }} />
              </span>
              {current === id ? (
                <span className="absolute top-2 right-2 grid size-6 place-items-center rounded-full bg-trail text-background">
                  <Check aria-hidden="true" className="size-4" />
                </span>
              ) : null}
            </span>
            <span className="mt-1.5 block font-semibold">{name}</span>
            <span className="block text-sm text-muted-foreground">{text}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function DesignPanel({ design, images, change, onPause, onTry }: { design: Design; images: boolean; change: Change; onPause: () => void; onTry: (theme: Theme) => void }) {
  const { theme, backdrop } = design;
  const [side, setSide] = useState<"light" | "dark">(theme.mode === "dark" ? "dark" : "light");
  const shown = theme.mode === "auto" ? side : theme.mode;
  const set = (part: Partial<Theme>) => change((now) => ({ ...now, theme: { ...now.theme, ...part } }));
  const colour = (name: keyof Palette) => (value: string) =>
    change((now) => ({ ...now, theme: { ...now.theme, [shown]: { ...now.theme[shown], [name]: value } } }), `colour ${shown} ${name}`);
  const problems = contrastProblems(theme, backdrop !== null);
  const first = findTemplate(theme.template)?.theme;
  const same = first !== undefined && sameTheme(first, theme);
  const fields: [keyof Palette, string][] = [
    ...(backdrop ? [] : ([["bg", "Background"]] as [keyof Palette, string][])),
    ...(theme.background === "plain" || backdrop ? [] : ([["bg2", theme.background === "fade" ? "Second colour" : "Pattern"]] as [keyof Palette, string][])),
    ["card", "Cards"], ["text", "Text"], ["accent", "Main colour"],
  ];
  return (
    <div className="space-y-7">
      <section aria-labelledby="looks">
        <h3 id="looks" className="text-lg font-semibold">Templates</h3>
        <p className="mt-1 mb-3 text-sm text-pretty text-muted-foreground">Only the look changes. Your cards and links stay.</p>
        <Templates current={same ? theme.template : ""} onTry={onTry} />
      </section>
      <section aria-labelledby="colours" className="space-y-4 border-t pt-6">
        <h3 id="colours" className="text-lg font-semibold">Colours</h3>
        <Options label="Light or dark" options={choices.mode} value={theme.mode} onChange={(mode) => set({ mode })} />
        {theme.mode === "auto" ? <Options label="Colours for" options={{ light: "Light mode", dark: "Dark mode" }} value={side} onChange={setSide} /> : null}
        <div className="grid grid-cols-2 gap-3">
          {fields.map(([name, label]) => (
            <ColorField key={`${shown} ${name}`} label={label} value={theme[shown][name]} onChange={colour(name)} />
          ))}
        </div>
        {images ? <PictureColours design={design} onTry={onTry} /> : null}
        <div role="status">
          {problems.length > 0 ? (
            <ul className="space-y-1 rounded-lg border border-destructive/50 p-3">
              {problems.map((problem) => (
                <li key={problem} className="flex gap-2 text-pretty">
                  <TriangleAlert aria-hidden="true" className="mt-1 size-4 shrink-0 text-destructive" />
                  {problem} Choose a darker or lighter one.
                </li>
              ))}
            </ul>
          ) : (
            <p className="flex items-center gap-2 text-sm text-muted-foreground"><Check aria-hidden="true" className="size-4" /> The text is easy to read on these colours.</p>
          )}
        </div>
      </section>
      <section aria-labelledby="style" className="space-y-5 border-t pt-6">
        <h3 id="style" className="text-lg font-semibold">Style</h3>
        <Options label="Font" options={choices.font} value={theme.font} onChange={(font) => set({ font })} />
        {images ? <BackdropField backdrop={backdrop} change={change} onPause={onPause} /> : null}
        {backdrop ? null : <Options label="Background" options={choices.background} value={theme.background} onChange={(background) => set({ background })} />}
        <Options label="Cards" options={choices.button} value={theme.button} onChange={(button) => set({ button })} />
        <Options label="Corners" options={choices.shape} value={theme.shape} onChange={(shape) => set({ shape })} />
        <Options label="Shadow" options={choices.shadow} value={theme.shadow} onChange={(shadow) => set({ shadow })} />
        <Options label="Space between cards" options={choices.spacing} value={theme.spacing} onChange={(spacing) => set({ spacing })} />
        <Options label="Photo and name" options={choices.align} value={theme.align} onChange={(align) => set({ align })} />
        <Options label="Shape of your photo" options={choices.portrait} value={theme.portrait} onChange={(portrait) => set({ portrait })} />
        {first && !same ? <Button variant="outline" onClick={() => set(first)}>Back to the template</Button> : null}
      </section>
    </div>
  );
}
