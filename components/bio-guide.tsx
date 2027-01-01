"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { LinkPicker } from "@/components/bio-add-link";
import { Templates } from "@/components/bio-design-panel";
import { Preview, type Links } from "@/components/bio-parts";
import { panel } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { hasLink, type Design, type Theme } from "@/lib/bio/design";
import { bioPath } from "@/lib/bio/paths";
import type { Choice } from "@/lib/bio/queries";
import { cn } from "cn";

const steps = ["look", "links", "publish"] as const;
const titles = { look: "Choose a look", links: "Add your first links", publish: "Publish it" };

/** From a name to a page that is online. Every step can be left out. */
export function Guide({ name, host, design, links, taken, onTheme, onAdd, onRemove, busy, problem, onPublish, onLeave }: {
  name: string; host: string; design: Design; links: Links; taken: Set<string>;
  onTheme: (theme: Theme) => void; onAdd: (link: Choice) => void; onRemove: (card: string) => void;
  busy: boolean; problem: string | null; onPublish: () => void; onLeave: () => void;
}) {
  const [at, setAt] = useState(0);
  const title = useRef<HTMLHeadingElement>(null);
  const started = useRef(false);
  const step = steps[at];
  useEffect(() => {
    // Reads the next step aloud, and keeps the focus off a button that is gone.
    if (started.current) title.current?.focus();
    started.current = true;
  }, [at]);
  const cards = design.cards.filter(hasLink);
  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <section aria-labelledby="guide" className={cn(panel, "min-w-0 p-5 sm:p-8")}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm text-muted-foreground">Step {at + 2} of 4</p>
            <h2 ref={title} id="guide" tabIndex={-1} className="mt-1 text-2xl font-semibold tracking-tight outline-none">{titles[step]}</h2>
          </div>
          <Button variant="ghost" onClick={onLeave} className="px-3">Skip to the editor</Button>
        </div>
        <div className="mt-5">
          {step === "look" ? (
            <>
              <p className="mb-4 text-pretty text-muted-foreground">You can change every colour later, and try another look at any time.</p>
              <Templates current={design.theme.template} onTry={onTheme} />
            </>
          ) : step === "links" ? (
            <>
              <p className="mb-4 text-pretty text-muted-foreground">Choose from your links, or paste the address of a profile or website.</p>
              {cards.length > 0 ? (
                <ul aria-label="On your page" className="mb-5 divide-y rounded-xl border">
                  {cards.map((card) => {
                    const label = ("title" in card && card.title) || links[card.linkId]?.code;
                    return (
                      <li key={card.id} className="flex items-center gap-2 py-1 pr-1 pl-4">
                        <span className="min-w-0 flex-1 truncate font-semibold">{label}</span>
                        <Button variant="ghost" size="icon" aria-label={`Remove ${label}`} onClick={() => onRemove(card.id)}><X aria-hidden="true" /></Button>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
              <LinkPicker host={host} taken={taken} onAdd={onAdd} />
            </>
          ) : (
            <>
              <p className="text-lg text-pretty">Your page will be at <strong className="font-semibold break-all">{host}{bioPath(name)}</strong>.</p>
              <p className="mt-2 text-pretty text-muted-foreground">
                {cards.length === 0 ? "It has no links yet. You can publish it anyway, or add them in the editor first." : "Anyone with the address can open it. You can take it offline at any time."}
              </p>
              {problem ? <p role="alert" className="mt-4 text-destructive">{problem}</p> : null}
            </>
          )}
        </div>
        <div className="mt-8 flex flex-wrap justify-between gap-2 border-t pt-5">
          {at > 0 ? <Button variant="outline" onClick={() => setAt(at - 1)}>Back</Button> : <span />}
          {step === "publish" ? (
            <span className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={onLeave}>Edit more first</Button>
              <Button disabled={busy} onClick={onPublish}>{busy ? "Publishing…" : "Publish"}</Button>
            </span>
          ) : (
            <Button onClick={() => setAt(at + 1)}>{step === "links" && cards.length === 0 ? "Later" : "Next"}</Button>
          )}
        </div>
      </section>
      <section aria-label="Preview" className="lg:sticky lg:top-24">
        <div className="overflow-hidden rounded-[2.25rem] border-8 border-foreground/85 shadow-float">
          <Preview name={name} design={design} links={links} className="h-[min(36rem,70dvh)] overflow-y-auto [--view:min(36rem,70dvh)]" />
        </div>
      </section>
    </div>
  );
}
