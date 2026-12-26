"use client";

import { lazy, Suspense, useEffect, useRef, useState } from "react";
import type { Art } from "@/components/landing-art";
import { cn } from "cn";

const LandingArt = lazy(() => import("@/components/landing-art"));

/** A sheet of paper with the right shape from the start. Its drawing comes when it is nearly on screen. */
export function LazyArt({
  art,
  target,
  ratio,
  ready = true,
  className,
}: {
  art: Art;
  target: string;
  /** Width divided by height. */
  ratio: number;
  /** False while it is behind another tab. */
  ready?: boolean;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!box.current || !ready) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        setNear(true);
      },
      { rootMargin: "300px" },
    );
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [ready]);

  return (
    <div
      ref={box}
      style={{ aspectRatio: ratio, background: art.kind === "poster" ? art.content.paper : (art.design.background ?? "#ffffff") }}
      className={cn("overflow-hidden rounded-md shadow-float", className)}
    >
      {near ? (
        <Suspense>
          <LandingArt art={art} target={target} ratio={ratio} />
        </Suspense>
      ) : null}
    </div>
  );
}
