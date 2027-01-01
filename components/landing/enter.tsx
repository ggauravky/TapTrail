"use client";

import { useEffect, useRef } from "react";

const ease = "cubic-bezier(.2, .8, .2, 1)";
const from: Record<string, Keyframe> = {
  "": { opacity: 0, translate: "0 12px" },
  rows: { opacity: 0, translate: "0 12px" },
  bars: { scale: "1 0" },
  settle: { opacity: 0, translate: "0 40px", scale: "0.8" },
};

/**
 * Lets the parts of a section with `data-enter` come in once, when they are first seen. The server
 * sends everything in its final place, so without this script, or with reduced motion, nothing is missing.
 */
export function Enter() {
  const at = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const section = at.current?.parentElement;
    if (!section || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const waiting = new Map<Element, Animation[]>();
    const all: Animation[] = [];
    const watch = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) {
          if (!isIntersecting) continue;
          watch.unobserve(target);
          waiting.get(target)?.forEach((animation) => animation.play());
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    for (const element of section.querySelectorAll<HTMLElement>("[data-enter]")) {
      // What is on screen already, or above it, stays as it is.
      if (element.getBoundingClientRect().top < innerHeight) continue;
      const kind = element.dataset.enter ?? "";
      const parts = kind === "rows" || kind === "bars" ? [...element.children] : [element];
      const animations = parts.map((part, index) => {
        const animation = part.animate([from[kind] ?? from[""], {}], { duration: 500, delay: index * (kind === "rows" ? 110 : 50), easing: ease, fill: "backwards" });
        animation.pause();
        return animation;
      });
      waiting.set(element, animations);
      all.push(...animations);
      watch.observe(element);
    }
    const finish = () => all.forEach((animation) => animation.cancel());
    addEventListener("beforeprint", finish);
    return () => {
      watch.disconnect();
      removeEventListener("beforeprint", finish);
      finish();
    };
  }, []);
  return <span ref={at} hidden />;
}
