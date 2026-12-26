"use client";

import { Dialog } from "@base-ui/react/dialog";
import { Menu as MenuIcon, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "cn";

const pages = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/dashboard/links", label: "Links" },
  { href: "/dashboard/qr", label: "QR codes" },
  { href: "/dashboard/analytics", label: "Analytics" },
] as const;

const adminPages = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/users", label: "Users" },
  { href: "/admin/links", label: "Links" },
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

/** Remembers the page it was opened on, so following a link closes it. */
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
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  const hidden = hideFrom === "md" ? "md:hidden" : "lg:hidden";
  const current = (href: string) => /^\/(?:dashboard|admin)/.test(href) && isOpen(href, path);
  return (
    <Dialog.Root
      open={openedOn === path}
      onOpenChange={(open) => setOpenedOn(open ? path : null)}
    >
      <Dialog.Trigger
        render={<Button variant="ghost" size="icon" className={hidden} />}
        aria-label="Menu"
      >
        <MenuIcon aria-hidden="true" className="size-5" />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop
          className={cn(
            "fixed inset-0 z-40 bg-black/45 transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0 dark:bg-black/65",
            hidden,
          )}
        />
        <Dialog.Popup
          className={cn(
            "fixed inset-x-0 top-0 z-50 rounded-b-2xl border-b bg-popover p-3 pb-4 shadow-float transition-[opacity,transform] duration-250 ease-out-soft outline-none data-ending-style:-translate-y-4 data-ending-style:opacity-0 data-starting-style:-translate-y-4 data-starting-style:opacity-0",
            hidden,
          )}
        >
          <div className="flex items-center justify-between pl-3">
            <Dialog.Title className="font-semibold text-muted-foreground">Menu</Dialog.Title>
            <Dialog.Close render={<Button variant="ghost" size="icon" />} aria-label="Close menu">
              <X aria-hidden="true" className="size-5" />
            </Dialog.Close>
          </div>
          <nav aria-label="Main">
            {items.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                onClick={() => setOpenedOn(null)}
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
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export const MobileNav = ({ admin = false, children }: { admin?: boolean; children?: React.ReactNode }) => (
  <MobileMenu items={admin ? adminPages : pages} hideFrom={admin ? "lg" : "md"}>{children}</MobileMenu>
);
