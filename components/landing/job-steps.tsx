"use client";

import { useEffect, useRef, useState } from "react";

/** Tells the pinned card which step is in the middle of the window. CSS shows the card only where there is room and motion is welcome. */
export function JobSteps({ card, children }: { card: React.ReactNode; children: React.ReactNode }) {
  const list = useRef<HTMLOListElement>(null);
  const [step, setStep] = useState(1);
  useEffect(() => {
    const watch = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) if (isIntersecting) setStep(Number((target as HTMLElement).dataset.job));
      },
      { rootMargin: "-50% 0px -50% 0px" },
    );
    list.current?.querySelectorAll("[data-job]").forEach((item) => watch.observe(item));
    return () => watch.disconnect();
  }, []);
  return (
    <div className="jobs mt-12">
      <div data-step={step} className="job-pin">
        {card}
      </div>
      <ol ref={list} className="min-w-0 flex-1">
        {children}
      </ol>
    </div>
  );
}
