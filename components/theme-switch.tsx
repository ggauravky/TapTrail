"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/button";
const themes = [
  { value: "system", label: "Same as device", Icon: Monitor },
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
];

export function ThemeSwitch() {
  const { theme, setTheme } = useTheme();
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const popover = useRef<HTMLDivElement>(null);
  const [used, setUsed] = useState(false);

  function choose(next: string) {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still) return setTheme(next);
    // The page fades as one picture, so no element may fade alone as well.
    const root = document.documentElement;
    const change = () => {
      root.classList.add("theme-change");
      flushSync(() => setTheme(next));
    };
    const done = () => root.classList.remove("theme-change");
    if (document.startViewTransition) {
      void document.startViewTransition(change).finished.finally(done);
    } else {
      change();
      setTimeout(done, 50);
    }
  }

  // The browser's own popover: it closes with Escape or a tap beside it.
  return (
    <>
      <Button ref={button} variant="ghost" size="icon" popoverTarget={id} aria-label="Theme">
        <Sun aria-hidden="true" className="dark:hidden" />
        <Moon aria-hidden="true" className="hidden dark:block" />
      </Button>
      <div
        ref={popover}
        id={id}
        popover="auto"
        role="radiogroup"
        aria-label="Theme"
        onBeforeToggle={(event) => {
          if (event.newState !== "open" || !button.current) return;
          const { bottom, right } = button.current.getBoundingClientRect();
          const { style } = event.currentTarget;
          style.top = `${bottom + 6}px`;
          style.right = `${Math.max(12, document.documentElement.clientWidth - right)}px`;
          setUsed(true);
        }}
        className="fixed inset-auto min-w-48 rounded-xl border bg-popover p-1.5 text-popover-foreground opacity-0 shadow-float transition-[opacity,display,overlay] transition-discrete duration-150 open:opacity-100 starting:open:opacity-0"
      >
        {used
          ? themes.map(({ value, label, Icon }) => (
              <label
                key={value}
                // A key press chooses too, but leaves the choice open.
                onClick={(event) => (event.detail > 0 ? popover.current?.hidePopover() : undefined)}
                className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-3 select-none hover:bg-accent has-checked:font-semibold has-focus-visible:ring-3 has-focus-visible:ring-ring/60 sm:min-h-9"
              >
                <input
                  type="radio"
                  name={id}
                  value={value}
                  checked={theme === value}
                  onChange={() => choose(value)}
                  className="peer sr-only"
                />
                <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                {label}
                <span className="ml-auto h-4 w-2 rounded-[2px] bg-marker ring-1 ring-foreground/25 not-peer-checked:hidden" />
              </label>
            ))
          : null}
      </div>
    </>
  );
}
