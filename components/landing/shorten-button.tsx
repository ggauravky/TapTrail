"use client";

import { buttonVariants } from "@/components/ui/button";

export const PASTE_ID = "shorten";
export const LAST_PASTE_ID = "shorten-last";

const middle = (box: Element) => Math.abs(box.getBoundingClientRect().top - innerHeight / 2);

/** Goes to the nearest paste box. Without scripts, and from other pages, the address alone does it. */
export function ShortenButton({ className }: { className?: string }) {
  return (
    // A plain link: the router would move the page, but not the focus.
    // eslint-disable-next-line @next/next/no-html-link-for-pages
    <a
      href={`/#${PASTE_ID}`}
      className={buttonVariants({ className })}
      onClick={(event) => {
        // The router may keep the landing page, hidden, while another page is open.
        const boxes = [...document.querySelectorAll<HTMLElement>("[data-paste]")].filter((box) => box.checkVisibility());
        const box = boxes.toSorted((a, b) => middle(a) - middle(b))[0];
        if (!box) return;
        event.preventDefault();
        box.focus({ preventScroll: true });
        box.scrollIntoView({ block: "center" });
      }}
    >
      Shorten a link
    </a>
  );
}
