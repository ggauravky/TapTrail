"use client";

import { Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { TrailMarker } from "@/components/trail-marker";
import { cn } from "cn";

// A real link, so visitors who type it end up at a real page.
const NAME = "gaurav-portfolio";
const SOURCES = [
  { name: "Instagram", points: "right", place: "mr-[14%]" },
  { name: "WhatsApp", points: "left", place: "ml-[8%] mr-[6%]" },
  { name: "QR code", points: "right", place: "mr-[24%]" },
] as const;
type Source = (typeof SOURCES)[number]["name"];

const CLICKS: { from: Source; detail: string }[] = [
  { from: "Instagram", detail: "Phone in Karnataka" },
  { from: "QR code", detail: "Phone in Delhi" },
  { from: "Instagram", detail: "Laptop in Bavaria" },
  { from: "WhatsApp", detail: "Phone in Bagmati" },
  { from: "Instagram", detail: "Tablet in Tokyo" },
  { from: "WhatsApp", detail: "Phone in Kerala" },
  { from: "Instagram", detail: "Phone in Goa" },
  { from: "QR code", detail: "Phone in Karnataka" },
];
const END = CLICKS.length;

const board = "bg-white text-[#15201a] dark:bg-[#e8eeea]";
const tips = {
  right: "[clip-path:polygon(0_0,calc(100%-1.5rem)_0,100%_50%,calc(100%-1.5rem)_100%,0_100%)] pr-9 pl-4 sm:pl-5",
  left: "[clip-path:polygon(1.5rem_0,100%_0,100%_100%,1.5rem_100%,0_50%)] pr-4 pl-9 sm:pr-5",
};

/** A signpost: the short link on top, and one arm for every place its clicks come from. */
export function LiveDemo() {
  const [shown, setShown] = useState(0);
  const [playing, setPlaying] = useState(false);
  const box = useRef<HTMLElement>(null);

  // Starts once, when it is on screen. With reduced motion it goes straight to the result.
  useEffect(() => {
    if (!box.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        if (matchMedia("(prefers-reduced-motion: reduce)").matches) setShown(END);
        else setPlaying(true);
      },
      { threshold: 0.35 },
    );
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!playing || shown >= END) return;
    const timer = setTimeout(() => setShown(shown + 1), shown === 0 ? 600 : 800);
    return () => clearTimeout(timer);
  }, [playing, shown]);

  const done = shown >= END;
  const latest = CLICKS[shown - 1];
  const Control = done ? RotateCcw : playing ? Pause : Play;

  function control() {
    if (done) {
      setShown(0);
      setPlaying(true);
    } else setPlaying(!playing);
  }

  return (
    <figure ref={box} className="min-w-0">
      <p className="sr-only">
        Example: the short link {NAME} gets eight sample clicks. Four come from Instagram, two from WhatsApp and two from
        its QR code.
      </p>
      <div aria-hidden="true" className="relative pb-6">
        {/* The post behind the boards. */}
        <span className="absolute inset-y-0 left-[18%] w-3 rounded-t-full bg-white/30 sm:w-4" />

        <div className={cn("relative flex min-h-18 items-center gap-3 rounded-lg px-4 shadow-float sm:min-h-22 sm:gap-4 sm:px-5", board)}>
          <TrailMarker className="h-8 w-4 rounded-[3px] sm:h-10 sm:w-5" />
          <span className="min-w-0 flex-1 truncate pt-[0.2em] text-xl font-extrabold tracking-tight sm:text-3xl">
            /{NAME}
          </span>
          <span className="text-right leading-none">
            <span key={shown} className={cn("block text-3xl font-extrabold tabular-nums sm:text-4xl", shown > 0 && "animate-tick")}>
              {shown}
            </span>
            <span className="text-sm">{shown === 1 ? "click" : "clicks"}</span>
          </span>
        </div>

        <ul className="relative mt-5 space-y-3.5 sm:mt-7 sm:space-y-4">
          {SOURCES.map(({ name, points, place }) => {
            const count = CLICKS.slice(0, shown).filter(({ from }) => from === name).length;
            return (
              <li key={name} className={place}>
                <div className={cn("flex h-13 items-center gap-3 rounded-sm font-bold sm:h-15 sm:text-lg", board, tips[points])}>
                  <span className="flex-1 pt-[0.2em]">{name}</span>
                  <span className="flex gap-1">
                    {Array.from({ length: count }, (_, index) => (
                      <span
                        key={index}
                        className={cn(
                          "h-5 w-2.5 animate-stamp rounded-[2px]",
                          index === count - 1 && latest?.from === name ? "bg-marker" : "bg-[#17513b]",
                        )}
                      />
                    ))}
                  </span>
                  <span className="w-4 pt-[0.2em] text-right tabular-nums">{count}</span>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <figcaption className="flex min-h-11 items-center justify-between gap-3 border-t-2 border-white/30 pt-2">
        <span className="min-w-0 pt-[0.2em]">
          {latest ? (
            <span key={shown} aria-hidden="true" className="block animate-arrive truncate font-semibold">
              {latest.detail}
            </span>
          ) : null}
          <span className="block text-sm text-white/80">Sample clicks</span>
        </span>
        <button
          type="button"
          onClick={control}
          className="-mr-3 inline-flex h-11 shrink-0 items-center gap-2 rounded-lg px-3 font-semibold outline-none hover:bg-white/12 focus-visible:ring-3 focus-visible:ring-white"
        >
          <Control aria-hidden="true" className="size-4" />
          <span className="pt-[0.2em]">{done ? "Replay" : playing ? "Pause" : "Play"}</span>
        </button>
      </figcaption>
    </figure>
  );
}
