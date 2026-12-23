"use client";

import { Copy, Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { TrailMarker } from "@/components/trail-marker";
import { cn } from "cn";

// A real link, so visitors who type it end up where the demo says.
const ADDRESS = "https://ggauravky.vercel.app/";
const NAME = "gaurav-portfolio";
const CLICKS = [
  { from: "instagram.com", detail: "India, phone" },
  { from: "Direct or unknown", detail: "Nepal, phone" },
  { from: "instagram.com", detail: "India, phone" },
  { from: "wa.me", detail: "Germany, laptop" },
  { from: "instagram.com", detail: "Japan, tablet" },
  { from: "Direct or unknown", detail: "India, laptop" },
  { from: "instagram.com", detail: "Brazil, phone" },
  { from: "wa.me", detail: "India, phone" },
];
const SITES = ["instagram.com", "Direct or unknown", "wa.me"];

// The demo is one counter. Each stretch of it shows a different moment.
const TYPED = Math.ceil(ADDRESS.length / 2);
const PRESSED = TYPED + 1;
const SHORT = PRESSED + 1;
const END = SHORT + CLICKS.length;

const wait = (tick: number) => {
  if (tick === 0) return 500;
  if (tick < TYPED) return 55;
  if (tick === TYPED) return 450;
  if (tick === PRESSED) return 260;
  return tick === SHORT ? 900 : 720;
};

export function LiveDemo({ host }: { host: string }) {
  const [tick, setTick] = useState(0);
  const [playing, setPlaying] = useState(false);
  const box = useRef<HTMLElement>(null);

  // Starts once, when it is on screen. With reduced motion it goes straight to the result.
  useEffect(() => {
    if (!box.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        if (matchMedia("(prefers-reduced-motion: reduce)").matches) setTick(END);
        else setPlaying(true);
      },
      { threshold: 0.35 },
    );
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!playing || tick >= END) return;
    const timer = setTimeout(() => setTick(tick + 1), wait(tick));
    return () => clearTimeout(timer);
  }, [playing, tick]);

  const done = tick >= END;
  const short = tick >= SHORT;
  const seen = CLICKS.slice(0, Math.max(0, tick - SHORT));
  const latest = seen.map((click, index) => ({ ...click, index })).slice(-3).reverse();
  const Control = done ? RotateCcw : playing ? Pause : Play;

  function control() {
    if (done) {
      setTick(0);
      setPlaying(true);
    } else setPlaying(!playing);
  }

  return (
    <figure ref={box} className="min-w-0">
      <div className="rounded-2xl bg-card text-card-foreground shadow-float">
        <div className="flex items-center justify-between border-b py-2 pr-2 pl-4 sm:pl-6">
          <figcaption className="pt-[0.2em] font-semibold whitespace-nowrap max-sm:text-sm">
            Demo <span className="font-normal text-muted-foreground">with sample clicks</span>
          </figcaption>
          <button
            type="button"
            onClick={control}
            className="inline-flex h-11 items-center gap-2 rounded-lg px-3 text-sm whitespace-nowrap font-semibold outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60 sm:h-10"
          >
            <Control aria-hidden="true" className="size-4" />
            <span className="pt-[0.2em]">{done ? "Play again" : playing ? "Pause" : "Play"}</span>
          </button>
        </div>

        <p className="sr-only">
          The portfolio address {ADDRESS} is shortened to {host}/{NAME}. Eight sample clicks then
          arrive: four from instagram.com, two from wa.me and two direct.
        </p>

        <div aria-hidden="true" className="p-4 sm:p-6">
          <div className="flex h-12 items-center gap-2 rounded-lg border border-input bg-background pr-1 pl-3">
            <span className="flex min-w-0 flex-1 justify-end overflow-hidden pt-[0.15em] whitespace-nowrap">
              <span className="mr-auto">
                {ADDRESS.slice(0, tick * 2)}
                {tick > 0 && tick <= TYPED ? (
                  <span className="ml-px inline-block h-5 w-0.5 translate-y-1 bg-foreground" />
                ) : null}
              </span>
            </span>
            <span
              className={cn(
                "inline-flex h-9.5 items-center rounded-md bg-primary px-3.5 pt-[0.2em] text-sm font-semibold text-primary-foreground transition-[transform,background-color] duration-150",
                tick === PRESSED && "scale-94 bg-primary-hover",
              )}
            >
              Shorten
            </span>
          </div>

          <div className="@container relative mt-3 h-16">
            <div className="absolute inset-0 rounded-lg border-2 border-dashed" />
            {short ? (
              <div className="absolute inset-0 flex animate-stamp items-center gap-2 rounded-lg bg-sign px-3 text-white @3xs:gap-3 @3xs:px-4">
                <TrailMarker className="h-6 w-3" />
                <span className="min-w-0 flex-1 truncate pt-[0.2em] font-bold @3xs:text-lg sm:text-xl">
                  <span className="hidden font-normal text-white/80 @md:inline">{host}/</span>
                  {NAME}
                </span>
                <Copy className="size-4.5 shrink-0" />
              </div>
            ) : null}
          </div>

          <div className="mt-5 grid gap-x-6 gap-y-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
            <div>
              <p className="flex items-baseline gap-2 border-b pb-2">
                <span key={seen.length} className={cn("text-4xl font-bold tabular-nums", seen.length > 0 && "animate-tick")}>
                  {seen.length}
                </span>
                <span className="text-muted-foreground">{seen.length === 1 ? "click" : "clicks"}</span>
              </p>
              <ul className="mt-3 space-y-1">
                {SITES.map((name) => {
                  const count = seen.filter((click) => click.from === name).length;
                  return (
                    <li key={name} className="relative flex h-8 items-center justify-between overflow-hidden rounded-md px-2.5 pt-[0.15em] text-sm">
                      <span
                        className="absolute inset-0 origin-left rounded-md bg-trail-tint transition-transform duration-500 ease-out-soft"
                        style={{ transform: `scaleX(${count / 4})` }}
                      />
                      <span className="relative truncate">{name}</span>
                      <span className="relative font-semibold tabular-nums">{count}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
            <div className="hidden sm:block">
              <p className="flex h-12 items-end border-b pb-2 text-muted-foreground">Latest</p>
              <ul className="mt-3 h-[6.5rem] space-y-1 overflow-hidden">
                {latest.map((click) => (
                  <li key={click.index} className="flex h-8 animate-arrive items-center gap-2.5 text-sm">
                    <TrailMarker className="h-3.5 w-1.75" />
                    <span className="truncate pt-[0.15em]">{click.detail}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </figure>
  );
}
