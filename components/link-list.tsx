"use client";

import { Plus, Search } from "lucide-react";
import Link from "next/link";
import { useSelectedLayoutSegments } from "next/navigation";
import { useState } from "react";
import { TrailMarker } from "@/components/trail-marker";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "cn";

export type ListedLink = {
  id: string;
  code: string;
  destination: string;
  active: boolean;
  clicks: number;
};

const number = new Intl.NumberFormat("en");

export function LinkList({ links, truncated }: { links: ListedLink[]; truncated: boolean }) {
  const [, openId] = useSelectedLayoutSegments();
  const [query, setQuery] = useState("");
  const wanted = query.trim().toLowerCase();
  const shown = wanted
    ? links.filter((link) => `${link.code} ${link.destination}`.toLowerCase().includes(wanted))
    : links;

  return (
    <aside
      aria-label="Your links"
      className={cn(
        "order-2 min-w-0 pb-10 lg:order-1 lg:border-r lg:py-8 lg:pr-6",
        openId && "hidden lg:block",
      )}
    >
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">Links</h2>
        {openId ? (
          <Link
            href="/dashboard"
            className={buttonVariants({ variant: "outline", className: "h-11 gap-2 px-4" })}
          >
            <Plus aria-hidden="true" />
            New link
          </Link>
        ) : null}
      </div>

      {links.length === 0 ? (
        <div className="mt-3 flex gap-3 border-t pt-4">
          <TrailMarker active={false} className="mt-0.5" />
          <p className="text-muted-foreground">
            No links yet. Shorten your first address and it is listed here with its clicks.
          </p>
        </div>
      ) : (
        <>
          {links.length > 6 ? (
            <div className="relative mt-3">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-3.5 left-3 size-4 text-muted-foreground"
              />
              <Input
                type="search"
                aria-label="Find a link"
                placeholder="Find a link"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className="h-11 bg-card pl-9 text-base"
              />
            </div>
          ) : null}
          <ul className="mt-3 space-y-1 lg:max-h-[calc(100dvh-14rem)] lg:overflow-y-auto">
            {shown.map((link) => (
              <li key={link.id}>
                <Link
                  href={`/dashboard/links/${link.id}`}
                  aria-current={link.id === openId ? "page" : undefined}
                  className="flex min-h-15 items-center gap-3 rounded-lg px-3 py-2 outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset aria-[current=page]:bg-card aria-[current=page]:ring-1 aria-[current=page]:ring-border"
                >
                  <TrailMarker active={link.active} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">
                      {link.code}
                      {link.active ? null : (
                        <span className="ml-2 font-normal text-muted-foreground">Off</span>
                      )}
                    </span>
                    <span className="block truncate text-sm text-muted-foreground">
                      {link.destination.replace(/^https?:\/\//, "")}
                    </span>
                  </span>
                  <span className="text-right tabular-nums">
                    {number.format(link.clicks)}
                    <span className="sr-only"> clicks</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {shown.length === 0 ? (
            <p role="status" className="mt-3 text-muted-foreground">
              No link matches “{query.trim()}”.
            </p>
          ) : null}
          {truncated ? (
            <p className="mt-3 text-sm text-muted-foreground">
              Showing your {links.length} newest links.
            </p>
          ) : null}
        </>
      )}
    </aside>
  );
}
