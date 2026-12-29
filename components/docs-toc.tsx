"use client";

import { useEffect, useState } from "react";

type Item = { id: string; title: string };

/** The list of headings beside a guide. It marks the part that is being read. */
export function DocsToc({ items }: { items: Item[] }) {
  const [current, setCurrent] = useState("");
  useEffect(() => {
    const headings = items.flatMap(({ id }) => document.getElementById(id) ?? []);
    let frame = 0;
    // The last heading above the upper third of the window is the one being read. At the end of the page it is the last one.
    const update = () => {
      frame = 0;
      const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      const line = atEnd ? Infinity : window.innerHeight / 3;
      setCurrent(headings.findLast((heading) => heading.getBoundingClientRect().top < line)?.id ?? "");
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(update);
    };
    onScroll();
    addEventListener("scroll", onScroll, { passive: true });
    return () => {
      removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [items]);

  return (
    <ul className="border-l">
      {items.map(({ id, title }) => (
        <li key={id}>
          <a
            href={`#${id}`}
            aria-current={id === current ? "location" : undefined}
            className="-ml-px block border-l border-transparent py-1.5 pl-4 text-[0.9375rem] leading-snug text-muted-foreground transition-colors duration-150 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/60 aria-[current=location]:border-trail aria-[current=location]:text-foreground"
          >
            {title}
          </a>
        </li>
      ))}
    </ul>
  );
}
