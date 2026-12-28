"use client";

import { Menu as MenuIcon, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "cn";

const pages = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/dashboard/links", label: "Links" },
  { href: "/dashboard/analytics", label: "Analytics" },
  { href: "/dashboard/assistants", label: "Assistants" },
] as const;

const adminPages = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/users", label: "Users" },
  { href: "/admin/links", label: "Links" },
  { href: "/admin/assistants", label: "Assistants" },
  { href: "/admin/reports", label: "Reports" },
  { href: "/admin/domains", label: "Domains" },
  { href: "/admin/log", label: "Log" },
] as const;

const isOpen = (href: string, path: string) =>
  href === "/dashboard" || href === "/admin" ? path === href : path.startsWith(href);

export function AppNav({ admin = false }: { admin?: boolean }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="hidden h-full items-center gap-1 md:flex">
      {(admin ? adminPages : pages).map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          aria-current={isOpen(href, path) ? "page" : undefined}
          className="relative flex h-10 items-center rounded-lg px-3 pt-[0.2em] text-[0.9375rem] font-semibold text-muted-foreground transition-colors duration-150 outline-none after:absolute after:inset-x-3 after:-bottom-3 after:h-1 after:rounded-t-[3px] after:bg-marker after:opacity-0 hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/60 aria-[current=page]:text-foreground aria-[current=page]:after:opacity-100"
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}

type Item = { href: string; label: string };

/**
 * Uses the browser's own dialog, which keeps the focus inside and closes with
 * Escape. It is always in the page, so opening it has nothing to build: a library
 * took a third of a second for that on a slow phone.
 */
export function MobileMenu({
  items,
  hideFrom = "md",
  children,
}: {
  items: readonly Item[];
  hideFrom?: "md" | "lg";
  children?: React.ReactNode;
}) {
  const path = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  const hidden = hideFrom === "md" ? "md:hidden" : "lg:hidden";
  const current = (href: string) => /^\/(?:dashboard|admin)/.test(href) && isOpen(href, path);
  const close = () => dialog.current?.close();
  // Also closes it for links inside `children` and for the back button.
  useEffect(() => dialog.current?.close(), [path]);

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className={hidden}
        aria-label="Menu"
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        <MenuIcon aria-hidden="true" className="size-5" />
      </Button>
      <dialog
        ref={dialog}
        aria-label="Menu"
        // Only a tap beside the panel reaches the dialog itself.
        onClick={(event) => (event.target === event.currentTarget ? close() : undefined)}
        className={cn(
          "fixed inset-x-0 top-0 w-full max-w-none -translate-y-4 rounded-b-2xl border-b bg-popover text-popover-foreground opacity-0 shadow-float outline-none",
          "transition-[opacity,translate,display,overlay] transition-discrete duration-250 ease-out-soft",
          "open:translate-y-0 open:opacity-100 starting:open:-translate-y-4 starting:open:opacity-0",
          "backdrop:bg-black/45 dark:backdrop:bg-black/65",
          hidden,
        )}
      >
        <div className="p-3 pb-4">
          <div className="flex items-center justify-between pl-3">
            <p aria-hidden="true" className="font-semibold text-muted-foreground">
              Menu
            </p>
            <Button variant="ghost" size="icon" aria-label="Close menu" onClick={close}>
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
                  "flex min-h-13 items-center gap-3 rounded-lg px-3 text-xl font-semibold outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60",
                  "before:h-5 before:w-2.5 before:rounded-[2px] before:border-2 before:border-muted-foreground/60",
                  "aria-[current=page]:before:border-0 aria-[current=page]:before:bg-marker",
                )}
              >
                {label}
              </Link>
            ))}
          </nav>
          {children}
        </div>
      </dialog>
    </>
  );
}

export const MobileNav = ({ admin = false, children }: { admin?: boolean; children?: React.ReactNode }) => (
  <MobileMenu items={admin ? adminPages : pages} hideFrom={admin ? "lg" : "md"}>{children}</MobileMenu>
);
