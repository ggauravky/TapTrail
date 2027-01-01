"use client";

import { useId, useRef, useState } from "react";
import { cn } from "cn";

export type EditorTab = { id: string; label: string; content: React.ReactNode };

/**
 * The frame of both QR editors. The preview is always in view.
 * Wide screens show every setting on the left, and preview and download on the right.
 * Phones show the preview on top, then tabs, then the settings of one tab.
 */
export function EditorShell({
  preview,
  previewHeight,
  tabs,
  download,
}: {
  preview: React.ReactNode;
  /** Height of the preview on phones, in rem. It is fixed, so nothing below it moves. */
  previewHeight: number;
  tabs: EditorTab[];
  download: React.ReactNode;
}) {
  const id = useId();
  const [active, setActive] = useState(tabs[0].id);
  const list = useRef<HTMLDivElement>(null);
  const settings = useRef<HTMLDivElement>(null);
  const all = [...tabs.map(({ id, label }) => ({ id, label })), { id: "download", label: "Download" }];

  const choose = (next: string) => {
    setActive(next);
    // Another tab starts at its top, instead of somewhere in the middle.
    const frame = settings.current;
    if (frame && frame.getBoundingClientRect().top < (list.current?.getBoundingClientRect().bottom ?? 0) - 1) {
      frame.scrollIntoView();
    }
  };
  const move = (event: React.KeyboardEvent) => {
    const at = all.findIndex((tab) => tab.id === active);
    const next = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: all.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const tab = all[(next + all.length) % all.length];
    choose(tab.id);
    list.current?.querySelector<HTMLElement>(`[data-tab="${tab.id}"]`)?.focus();
  };
  const panel = (tab: string, label: string) => ({
    id: `${id}-${tab}`,
    role: "tabpanel",
    "aria-label": label,
    className: cn(tab !== active && "max-lg:hidden"),
  });

  return (
    <div
      style={{ "--preview": `${previewHeight}rem` } as React.CSSProperties}
      className="flex flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-6"
    >
      {/* On a very low screen, such as a phone on its side, the preview scrolls away to leave room. */}
      <div
        ref={list}
        role="tablist"
        aria-label="Settings"
        onKeyDown={move}
        className="top-[calc(4rem+var(--preview))] z-10 order-2 -mx-4 flex h-14 items-center bg-background px-4 sm:-mx-6 sm:px-6 lg:hidden [@media(min-height:36rem)]:sticky"
      >
        <div className="flex w-full rounded-full bg-muted p-1">
          {all.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              data-tab={tab.id}
              aria-selected={tab.id === active}
              aria-controls={`${id}-${tab.id}`}
              tabIndex={tab.id === active ? 0 : -1}
              onClick={() => choose(tab.id)}
              className="min-h-10 flex-auto cursor-pointer rounded-full px-1 text-[0.9375rem] font-semibold text-muted-foreground transition-colors duration-150 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/60 aria-selected:bg-card aria-selected:text-foreground aria-selected:shadow-xs dark:aria-selected:bg-accent"
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* At least as high as the screen below the tabs, so the page never jumps up when a tab is short. */}
      <div
        ref={settings}
        className={cn(
          "order-3 scroll-mt-[calc(7.5rem+var(--preview))] lg:order-none lg:divide-y lg:rounded-xl lg:border lg:bg-card lg:shadow-card",
          "max-lg:min-h-[calc(100dvh-7.5rem-var(--preview))]",
          active === "download" && "max-lg:hidden",
        )}
      >
        {tabs.map(({ id: tab, label, content }) => (
          <div key={tab} {...panel(tab, label)}>
            <div className="divide-y max-lg:rounded-xl max-lg:border max-lg:bg-card max-lg:shadow-card">{content}</div>
          </div>
        ))}
      </div>

      {/* When the window is low, the download part scrolls on its own and the preview stays. */}
      <div className="contents lg:sticky lg:top-20 lg:flex lg:max-h-[max(34rem,calc(100dvh-6rem))] lg:flex-col lg:divide-y lg:rounded-xl lg:border lg:bg-card lg:shadow-card">
        <div className="top-16 z-10 order-1 -mx-4 h-(--preview) bg-background px-4 pt-2 sm:-mx-6 sm:px-6 lg:static lg:mx-0 lg:h-auto lg:rounded-xl lg:bg-transparent lg:p-0 [@media(min-height:36rem)]:sticky">
          <div className="flex h-full items-center gap-4 rounded-xl border bg-card p-2.5 shadow-card lg:block lg:border-0 lg:bg-transparent lg:p-5 lg:pb-3 lg:shadow-none">
            {preview}
          </div>
        </div>
        <div
          {...panel("download", "Download")}
          className={cn(
            "relative order-4 lg:block lg:min-h-0 lg:overflow-y-auto",
            active === "download" ? "max-lg:min-h-[calc(100dvh-7.5rem-var(--preview))]" : "max-lg:hidden",
          )}
        >
          <div className="p-4 max-lg:rounded-xl max-lg:border max-lg:bg-card max-lg:shadow-card lg:p-5">{download}</div>
        </div>
      </div>
    </div>
  );
}
