"use client";

import { useId } from "react";
import { photoUrl } from "@/components/bio-parts";
import { Button } from "@/components/ui/button";
import { MIDDLE, type Focus } from "@/lib/bio/design";

const percent = (part: number) => Math.round(Math.min(1, Math.max(0, part)) * 100);
const sides = [{ side: "x", label: "Left to right" }, { side: "y", label: "Top to bottom" }] as const;

/** Which part of a cut picture stays in view: press on it, or use the two sliders. */
export function FocusField({ picture, x, y, onChange, onPause }: Focus & { picture: string; onChange: (to: Focus) => void; onPause: () => void }) {
  const id = useId();
  const follow = (event: React.PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    onChange({ x: percent((event.clientX - box.left) / box.width), y: percent((event.clientY - box.top) / box.height) });
  };
  return (
    <fieldset className="min-w-0">
      <legend className="font-semibold">What stays in view</legend>
      <p className="mt-1 mb-2 text-sm text-pretty text-muted-foreground">Press the most important part of the picture.</p>
      <div
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          follow(event);
        }}
        onPointerMove={(event) => event.currentTarget.hasPointerCapture(event.pointerId) && follow(event)}
        onPointerUp={onPause}
        onPointerCancel={onPause}
        className="relative w-fit max-w-full cursor-crosshair touch-none overflow-hidden rounded-lg border select-none"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- private, not for the image optimiser */}
        <img src={`${photoUrl(picture)}?w=480`} alt="" draggable={false} className="block max-h-52 min-h-16 max-w-full bg-muted" />
        <span
          aria-hidden="true"
          style={{ left: `${x}%`, top: `${y}%` }}
          className="pointer-events-none absolute size-7 -translate-1/2 rounded-full border-3 border-white bg-black/25 shadow-[0_0_0_2px_rgb(0_0_0/0.65)]"
        />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-4">
        {sides.map(({ side, label }) => (
          <div key={side} className="min-w-0">
            <label htmlFor={`${id}-${side}`} className="text-sm">{label}</label>
            <input
              id={`${id}-${side}`}
              type="range"
              min={0}
              max={100}
              value={side === "x" ? x : y}
              aria-valuetext={`${side === "x" ? x : y} percent`}
              onChange={(event) => onChange({ x, y, [side]: Number(event.target.value) })}
              onPointerUp={onPause}
              onBlur={onPause}
              className="h-11 w-full cursor-pointer accent-trail outline-none focus-visible:ring-3 focus-visible:ring-ring/60"
            />
          </div>
        ))}
      </div>
      {x !== MIDDLE.x || y !== MIDDLE.y ? (
        <Button
          variant="ghost"
          onClick={() => {
            onChange(MIDDLE);
            onPause();
          }}
          className="-ml-3 px-3"
        >
          Back to the middle
        </Button>
      ) : null}
    </fieldset>
  );
}
