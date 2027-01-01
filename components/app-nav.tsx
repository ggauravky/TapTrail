"use client";

import { Menu as MenuIcon, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "cn";

const pages = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/dashboard/links", label: "Links" },
  { href: "/dashboard/campaigns", label: "Campaigns" },
  { href: "/dashboard/bio", label: "Bio page" },
  { href: "/dashboard/analytics", label: "Analytics" },
  { href: "/dashboard/assistants", label: "Assistants" },
  { href: "/dashboard/api", label: "API" },
] as const;

const adminPages = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/users", label: "Users" },
  { href: "/admin/links", label: "Links" },
  { href: "/admin/pages", label: "Pages" },
  { href: "/admin/teams", label: "Teams" },
  { href: "/admin/assistants", label: "Assistants" },
  { href: "/admin/api", label: "API" },
  { href: "/admin/reports", label: "Reports" },
  { href: "/admin/security", label: "Security" },
  { href: "/admin/domains", label: "Domains" },
  { href: "/admin/log", label: "Log" },
] as const;

const isOpen = (href: string, path: string) =>
  href === "/dashboard" || href === "/admin" ? path === href : path.startsWith(href);

export function AppNav({ admin = false }: { admin?: boolean }) {
  return <Tabs admin={admin} path={usePathname()} />;
}

/** `path` is empty while the page does not know its own address yet. */
export function Tabs({ admin = false, path = "" }: { admin?: boolean; path?: string }) {
  return (
    <nav aria-label="Main" className="flex h-full items-center gap-1">
      {(admin ? adminPages : pages).map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          aria-current={isOpen(href, path) ? "page" : undefined}
          className="flex h-10 items-center rounded-full px-3 text-[0.9375rem] whitespace-nowrap font-medium text-muted-foreground transition-colors duration-150 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/60 aria-[current=page]:bg-accent aria-[current=page]:text-foreground"
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}

type Item = { href: string; label: string };

/**
 * Uses the browser's own popover, which closes with Escape or a tap beside it and
 * opens before any script has loaded. A modal dialog makes the browser go through
 * the whole page first: that took up to 0.4 seconds on a slow phone.
 */
export function MobileMenu({
  items,
  hideFrom = "md",
  children,
}: {
  items: readonly Item[];
  hideFrom?: "md" | "lg" | "xl";
  children?: React.ReactNode;
}) {
  const path = usePathname();
  const id = useId();
  const menu = useRef<HTMLDivElement>(null);
  const hidden = { md: "md:hidden", lg: "lg:hidden", xl: "xl:hidden" }[hideFrom];
  const current = (href: string) => /^\/(?:dashboard|admin)/.test(href) && isOpen(href, path);
  const close = () => menu.current?.hidePopover();
  // Also closes it for links inside `children` and for the back button.
  useEffect(() => menu.current?.hidePopover(), [path]);

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className={hidden}
        aria-label="Menu"
        popoverTarget={id}
      >
        <MenuIcon aria-hidden="true" className="size-5" />
      </Button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        className={cn(
          "fixed inset-x-2 top-2 bottom-auto m-0 max-h-[calc(100dvh-1rem)] w-auto max-w-none -translate-y-4 overflow-y-auto overscroll-contain rounded-2xl border bg-popover text-popover-foreground opacity-0 shadow-float outline-none",
          "transition-[opacity,translate,display,overlay] transition-discrete duration-250 ease-out-soft",
          "open:translate-y-0 open:opacity-100 starting:open:-translate-y-4 starting:open:opacity-0",
          "backdrop:bg-black/45 dark:backdrop:bg-black/65",
          hidden,
        )}
      >
        <div className="p-3 pb-4">
          <div className="flex items-center justify-between pl-4">
            <p aria-hidden="true" className="font-medium text-muted-foreground">
              Menu
            </p>
            <Button variant="ghost" size="icon" aria-label="Close menu" popoverTarget={id} popoverTargetAction="hide">
              <X aria-hidden="true" className="size-5" />
            </Button>
          </div>
          <nav aria-label="Main">
            {items.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                onClick={close}
                aria-current={current(href) ? "page" : undefined}
                className={cn(
                  "flex min-h-13 items-center rounded-xl px-4 text-lg font-medium outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60",
                  "aria-[current=page]:bg-accent",
                )}
              >
                {label}
              </Link>
            ))}
          </nav>
          {children}
        </div>
      </div>
    </>
  );
}

export const MobileNav = ({ admin = false, children }: { admin?: boolean; children?: React.ReactNode }) => (
  <MobileMenu items={admin ? adminPages : pages} hideFrom="xl">{children}</MobileMenu>
);
