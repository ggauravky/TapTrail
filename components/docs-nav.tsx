"use client";

import { Menu as MenuIcon, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";

type Group = { name: string; links: { href: string; label: string }[] };

const linkStyle =
  "flex min-h-11 items-center rounded-lg px-3 text-muted-foreground transition-colors duration-150 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/60 aria-[current=page]:bg-accent aria-[current=page]:font-medium aria-[current=page]:text-foreground lg:min-h-8 lg:text-[0.9375rem]";

function Links({ groups, path }: { groups: Group[]; path: string }) {
  return groups.map(({ name, links }) => (
    <div key={name || "home"} className="not-first:mt-6 lg:not-first:mt-4">
      {name ? <p className="px-3 pb-1 font-medium lg:text-[0.9375rem]">{name}</p> : null}
      <ul aria-label={name || undefined}>
        {links.map(({ href, label }) => (
          <li key={href}>
            <a href={href} aria-current={href === path ? "page" : undefined} className={linkStyle}>
              {label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  ));
}

/**
 * Changes the page without a full load. One handler for the whole list instead of a
 * Link for each of about forty entries, which made slow phones busy when a page opened.
 */
function useSoftLinks() {
  const router = useRouter();
  return (event: React.MouseEvent) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const href = event.target instanceof Element ? event.target.closest("a")?.getAttribute("href") : null;
    if (!href) return;
    event.preventDefault();
    router.push(href);
  };
}

export function DocsSidebar({ groups }: { groups: Group[] }) {
  return (
    <nav aria-label="Docs" onClick={useSoftLinks()}>
      <Links groups={groups} path={usePathname()} />
    </nav>
  );
}

const DRAWER = "docs-menu";

/** The browser's own popover, like the menu of the header: it opens before any script has loaded. */
export function DocsDrawer({ groups }: { groups: Group[] }) {
  const path = usePathname();
  const onClick = useSoftLinks();
  const drawer = useRef<HTMLDivElement>(null);
  useEffect(() => drawer.current?.hidePopover(), [path]);
  return (
    <>
      <Button variant="outline" popoverTarget={DRAWER} className="shrink-0">
        <MenuIcon aria-hidden="true" className="size-5" />
        All docs
      </Button>
      <div
        ref={drawer}
        id={DRAWER}
        popover="auto"
        role="dialog"
        aria-label="All docs"
        className="fixed inset-y-0 right-auto left-0 m-0 h-dvh max-h-none w-[min(20rem,88vw)] max-w-none -translate-x-6 overflow-y-auto overscroll-contain rounded-r-2xl border-r bg-popover text-popover-foreground opacity-0 shadow-float outline-none transition-[opacity,translate,display,overlay] transition-discrete duration-250 ease-out-soft backdrop:bg-black/45 open:translate-x-0 open:opacity-100 lg:hidden dark:backdrop:bg-black/65 starting:open:-translate-x-6 starting:open:opacity-0"
      >
        <div className="p-3 pb-[max(2rem,env(safe-area-inset-bottom))]">
          <div className="mb-2 flex items-center justify-between pl-3">
            <p className="text-lg font-semibold tracking-tight">Docs</p>
            <Button variant="ghost" size="icon" popoverTarget={DRAWER} popoverTargetAction="hide" aria-label="Close">
              <X aria-hidden="true" className="size-5" />
            </Button>
          </div>
          <nav aria-label="Docs" onClick={onClick}>
            <Links groups={groups} path={path} />
          </nav>
        </div>
      </div>
    </>
  );
}
