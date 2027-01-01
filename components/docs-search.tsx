"use client";

import { Search, X } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { mark, search, termsOf, type Entry } from "@/lib/docs/search";
import { cn } from "cn";

const PANEL = "docs-search";
export const SEARCH_INDEX = "/docs/search-index";

const noChange = () => () => undefined;
const isMac = () => /mac|iphone|ipad/i.test(navigator.userAgent);

/** Looks like a search box and opens the real one. It works before any script has loaded. */
export function SearchBox({ className, large = false }: { className?: string; large?: boolean }) {
  const mac = useSyncExternalStore(noChange, isMac, () => false);
  return (
    <button
      type="button"
      popoverTarget={PANEL}
      aria-keyshortcuts="Control+K Meta+K"
      className={cn(
        "flex w-full cursor-pointer items-center gap-3 rounded-full border border-input bg-card text-muted-foreground transition-colors duration-150 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/60",
        large ? "min-h-14 px-5 text-lg shadow-card" : "min-h-11 px-4 lg:min-h-10 lg:text-[0.9375rem]",
        className,
      )}
    >
      <Search aria-hidden="true" className={large ? "size-5" : "size-4.5"} />
      Search
      <kbd aria-hidden="true" className="ml-auto hidden w-14 rounded-md border bg-muted py-0.5 text-center font-sans text-sm sm:block">
        {mac ? "⌘ K" : "Ctrl K"}
      </kbd>
    </button>
  );
}

const Marked = ({ text, query }: { text: string; query: string }) =>
  mark(text, query).map((piece, index) =>
    piece.marked ? (
      <mark key={index} className="rounded-[3px] bg-trail-tint text-trail">
        {piece.text}
      </mark>
    ) : (
      piece.text
    ),
  );

/** One for all docs pages. The index is loaded when the search is opened for the first time. */
export function DocsSearch() {
  const panel = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [index, setIndex] = useState<Entry[]>();
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const loading = useRef(false);
  const id = useId();

  const asked = useDeferredValue(query);
  const hits = useMemo(() => (index ? search(index, asked) : []), [index, asked]);
  const empty = termsOf(asked).length === 0;
  const chosen = Math.min(active, hits.length - 1);

  function onOpen() {
    // The last search stays, ready to be typed over.
    input.current?.select();
    load();
  }

  function load() {
    if (loading.current) return;
    loading.current = true;
    setFailed(false);
    fetch(SEARCH_INDEX)
      .then((reply) => (reply.ok ? (reply.json() as Promise<Entry[]>) : Promise.reject(new Error(String(reply.status)))))
      .then(setIndex)
      .catch(() => {
        loading.current = false;
        setFailed(true);
      });
  }

  useEffect(() => {
    // React does not write this attribute. With it the browser itself starts in the field.
    input.current?.setAttribute("autofocus", "");
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
      event.preventDefault();
      panel.current?.togglePopover();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  const close = () => panel.current?.hidePopover();

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Tab") {
      // Only the field and the close button can be reached, so Tab stays in the panel.
      event.preventDefault();
      const button = panel.current?.querySelector<HTMLElement>("button");
      (document.activeElement === input.current ? button : input.current)?.focus();
      return;
    }
    if (event.target !== input.current || event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (hits.length === 0) return;
      const next = (chosen + (event.key === "ArrowDown" ? 1 : -1) + hits.length) % hits.length;
      setActive(next);
      list.current?.querySelectorAll("a")[next]?.scrollIntoView({ block: "nearest", behavior: "instant" });
    } else if (event.key === "Enter") {
      event.preventDefault();
      list.current?.querySelectorAll("a")[chosen]?.click();
    }
  }

  const status = failed
    ? "The search could not load."
    : empty
      ? "Search titles, headings and text."
      : !index
        ? "Loading…"
        : hits.length === 0
          ? "Nothing found. Try fewer or other words."
          : `${hits.length} ${hits.length === 1 ? "result" : "results"}`;

  return (
    <div
      ref={panel}
      id={PANEL}
      popover="auto"
      role="dialog"
      aria-label="Search the docs"
      onToggle={(event) => event.newState === "open" && onOpen()}
      onKeyDown={onKeyDown}
      className={cn(
        "fixed inset-x-2 top-2 bottom-auto m-0 mx-auto w-auto max-w-2xl -translate-y-3 overflow-hidden rounded-2xl border bg-popover text-popover-foreground opacity-0 shadow-float outline-none sm:top-[12vh]",
        "transition-[opacity,translate,display,overlay] transition-discrete duration-200 ease-out-soft",
        "backdrop:bg-black/45 open:translate-y-0 open:opacity-100 dark:backdrop:bg-black/65 starting:open:-translate-y-3 starting:open:opacity-0",
      )}
    >
      <div className="flex items-center gap-3 border-b py-1.5 pr-2 pl-5">
        <Search aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
        <input
          ref={input}
          type="text"
          role="combobox"
          aria-label="Search the docs"
          aria-expanded={hits.length > 0}
          aria-controls={`${id}-list`}
          aria-activedescendant={hits.length > 0 ? `${id}-${chosen}` : undefined}
          aria-autocomplete="list"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="go"
          placeholder="Search the docs"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
          }}
          className="min-h-12 min-w-0 flex-1 bg-transparent text-lg outline-none placeholder:text-muted-foreground"
        />
        <Button variant="ghost" size="icon" onClick={close} aria-label="Close search">
          <X aria-hidden="true" className="size-5" />
        </Button>
      </div>
      <div className="relative max-h-[min(32rem,calc(100dvh-6rem))] overflow-y-auto overscroll-contain p-2">
        <div className="flex items-center justify-between gap-3 px-3 py-2 text-muted-foreground">
          <p role="status">{status}</p>
          {failed ? (
            <Button variant="outline" onClick={load}>
              Try again
            </Button>
          ) : null}
        </div>
        <ul ref={list} id={`${id}-list`} role="listbox" aria-label="Results">
          {hits.map((hit, at) => (
            <li key={hit.href} role="presentation">
              <Link
                id={`${id}-${at}`}
                role="option"
                aria-selected={at === chosen}
                tabIndex={-1}
                href={hit.href}
                prefetch={false}
                onClick={close}
                onMouseMove={() => at !== active && setActive(at)}
                className="block rounded-xl px-3 py-2.5 outline-none aria-selected:bg-accent"
              >
                <span className="block font-medium">
                  <Marked text={hit.heading || hit.page} query={asked} />
                </span>
                {hit.heading ? (
                  <span className="block text-[0.9375rem] text-muted-foreground">
                    <Marked text={hit.page} query={asked} />
                  </span>
                ) : null}
                <span className="mt-0.5 line-clamp-2 text-[0.9375rem] text-muted-foreground">
                  <Marked text={hit.snippet} query={asked} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
