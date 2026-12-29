"use client";

import { useEffect, useRef } from "react";
import { cn } from "cn";

/**
 * The bar on top of every page. It lies flat at the top and becomes a floating, rounded
 * bar once the page has moved. Only its background changes, so nothing inside it shifts.
 */
export function HeaderFrame({ children }: { children: React.ReactNode }) {
  const bar = useRef<HTMLElement>(null);
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => {
      bar.current?.toggleAttribute("data-floating", !entry.isIntersecting);
    });
    if (top.current) watch.observe(top.current);
    return () => watch.disconnect();
  }, []);

  return (
    <>
      <div ref={top} aria-hidden="true" className="pointer-events-none absolute top-0 left-0 h-2 w-px" />
      <header ref={bar} className="group/bar sticky top-0 z-30 px-2 sm:px-4">
        <div className="relative isolate mx-auto flex h-16 w-full max-w-7xl items-center gap-2 px-2 sm:px-3 lg:px-4">
          <div
            aria-hidden="true"
            className={cn(
              "absolute inset-x-0 inset-y-1.5 -z-10 scale-x-[1.01] rounded-full border bg-background/97 opacity-0 shadow-lift",
              "transition-[opacity,scale] duration-200 ease-out-soft",
              // Blur is slow on phones, so it starts at tablet size.
              "sm:supports-backdrop-filter:bg-background/80 sm:supports-backdrop-filter:backdrop-blur-lg",
              "group-data-floating/bar:scale-x-100 group-data-floating/bar:opacity-100 dark:bg-popover/97 dark:sm:supports-backdrop-filter:bg-popover/80",
            )}
          />
          {children}
        </div>
      </header>
    </>
  );
}
