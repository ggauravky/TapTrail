"use client";

import { useId, useRef, useState } from "react";
import type { Art } from "@/components/landing-art";
import { LazyArt } from "@/components/lazy-art";
import { TrailMarker } from "@/components/trail-marker";
import { cn } from "cn";

export type UseCase = { name: string; title: string; link: string; points: string[]; art: Art; ratio: number };

export function UseCases({ cases, target }: { cases: UseCase[]; target: string }) {
  const id = useId();
  const [active, setActive] = useState(0);
  const list = useRef<HTMLDivElement>(null);

  const move = (event: React.KeyboardEvent) => {
    const to = { ArrowRight: active + 1, ArrowLeft: active - 1, Home: 0, End: cases.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const next = (to + cases.length) % cases.length;
    setActive(next);
    list.current?.querySelectorAll("button")[next].focus();
  };

  return (
    <div className="mt-10 sm:mt-12">
      <div ref={list} role="tablist" aria-label="Who it is for" onKeyDown={move} className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1 md:grid-cols-4">
        {cases.map(({ name }, index) => (
          <button
            key={name}
            type="button"
            role="tab"
            id={`${id}-tab-${index}`}
            aria-selected={index === active}
            aria-controls={`${id}-panel-${index}`}
            tabIndex={index === active ? 0 : -1}
            onClick={() => setActive(index)}
            className="min-h-12 rounded-lg px-2 pt-[0.2em] font-semibold text-muted-foreground transition-colors duration-150 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/60 aria-selected:bg-card aria-selected:text-foreground aria-selected:shadow-card sm:text-lg"
          >
            {name}
          </button>
        ))}
      </div>
      {/* All panels share one cell, so the page keeps its height when the tab changes. */}
      <div className="mt-8 grid sm:mt-12">
        {cases.map(({ name, title, link, points, art, ratio }, index) => (
          <div
            key={name}
            role="tabpanel"
            id={`${id}-panel-${index}`}
            aria-labelledby={`${id}-tab-${index}`}
            className={cn(
              "col-start-1 row-start-1 grid items-center gap-10 transition-opacity duration-200 md:grid-cols-2 lg:gap-16",
              index !== active && "invisible opacity-0",
            )}
          >
            <div>
              <h3 className="max-w-[20ch] text-3xl leading-tight font-bold tracking-tight text-balance sm:text-4xl">{title}</h3>
              <p className="mt-5 inline-flex h-12 items-center gap-3 rounded-lg bg-sign px-4 text-xl font-bold text-white">
                <TrailMarker />
                <span className="pt-[0.2em]">{link}</span>
              </p>
              <ul className="mt-6 max-w-[48ch] divide-y border-y text-lg">
                {points.map((point) => (
                  <li key={point} className="py-3.5 text-pretty">
                    {point}
                  </li>
                ))}
              </ul>
            </div>
            <div className="grid h-[22rem] place-items-center [--stage:22rem] sm:h-[30rem] sm:[--stage:30rem]">
              <div style={{ width: `min(100%, calc(var(--stage) * ${ratio}))` }}>
                <LazyArt art={art} target={target} ratio={ratio} ready={index === active} />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
