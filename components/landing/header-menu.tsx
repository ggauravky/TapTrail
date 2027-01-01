"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef } from "react";
import { Button } from "@/components/ui/button";

export type MenuItem = { href: string; label: string; text: string };

/** The router knows only pages, not files and other sites. */
const Item = ({ href, ...rest }: React.ComponentProps<"a"> & { href: string }) =>
  /^(?:https:|\/api\/)/.test(href) ? <a href={href} {...rest} /> : <Link href={href as never} prefetch={false} {...rest} />;

/** The browser's own popover: it opens before any script has loaded, closes with Escape, and gives the focus back. */
export function HeaderMenu({ label, items }: { label: string; items: readonly MenuItem[] }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const path = usePathname();
  useEffect(() => menu.current?.hidePopover(), [path]);

  return (
    <>
      <Button ref={button} variant="ghost" popoverTarget={id} className="group/menu gap-1 pr-3">
        {label}
        <ChevronDown aria-hidden="true" className="text-muted-foreground transition-transform duration-150 group-aria-expanded/menu:rotate-180" />
      </Button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        onBeforeToggle={(event) => {
          if (event.newState !== "open" || !button.current) return;
          const { bottom, left } = button.current.getBoundingClientRect();
          event.currentTarget.style.top = `${bottom + 10}px`;
          event.currentTarget.style.left = `${left - 8}px`;
        }}
        className="fixed inset-auto m-0 w-80 rounded-2xl border bg-popover p-2 text-popover-foreground opacity-0 shadow-float transition-[opacity,display,overlay] transition-discrete duration-150 open:opacity-100 starting:open:opacity-0"
      >
        <ul>
          {items.map((item) => (
            <li key={item.label}>
              <Item
                href={item.href}
                onClick={() => menu.current?.hidePopover()}
                className="block rounded-xl px-3.5 py-2.5 outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60"
              >
                <span className="block font-medium">{item.label}</span>
                <span className="block text-[0.9375rem] text-muted-foreground">{item.text}</span>
              </Item>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
