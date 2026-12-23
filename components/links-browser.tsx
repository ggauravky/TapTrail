"use client";

import { ChevronDown, Lock, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { RowActions, type LinkItem } from "@/components/link-actions";
import { TrailMarker } from "@/components/trail-marker";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const number = new Intl.NumberFormat("en");
const date = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

const states = { all: "All", on: "On", off: "Off" };
const stateNames = { on: null, blocked: "Disabled by TapTrail", off: "Off", expired: "Expired", full: "Limit reached" };
const orders = { newest: "Newest first", clicks: "Most clicks" };

function Row({ link }: { link: LinkItem }) {
  return (
    <li className="relative flex items-center gap-3 px-4 py-2 transition-colors duration-150 hover:bg-muted/50 sm:gap-4 sm:px-5">
      <TrailMarker active={link.state === "on"} />
      <div className="min-w-0 flex-1 py-1">
        <p className="flex items-center gap-2">
          {/* The link covers the row; the buttons sit above it. */}
          <Link
            href={`/dashboard/links/${link.id}`}
            className="truncate rounded-sm text-[1.0625rem] font-bold outline-none after:absolute after:inset-0 focus-visible:after:rounded-lg focus-visible:after:ring-3 focus-visible:after:ring-ring/60 focus-visible:after:ring-inset"
          >
            {link.code}
          </Link>
          {link.locked ? (
            <>
              <Lock aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="sr-only">Has a password</span>
            </>
          ) : null}
          {link.state === "on" ? null : (
            <span className="shrink-0 rounded-md bg-muted px-1.5 pt-px text-sm font-semibold text-muted-foreground">
              {stateNames[link.state]}
            </span>
          )}
        </p>
        <p className="truncate text-muted-foreground">{link.destination.replace(/^https?:\/\//, "")}</p>
        {link.tags.length > 0 ? (
          <ul aria-label="Tags" className="mt-1 flex flex-wrap gap-1.5">
            {link.tags.map((tag) => (
              <li key={tag} className="max-w-full truncate rounded-md bg-trail-tint px-1.5 pt-px text-sm">
                {tag}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <p className="hidden w-28 text-right text-sm text-muted-foreground lg:block">
        {date.format(new Date(link.created))}
      </p>
      <p className="shrink-0 text-right leading-tight font-bold tabular-nums sm:w-20">
        {number.format(link.clicks)}
        <span className="block text-sm font-normal text-muted-foreground">
          {link.clicks === 1 ? "click" : "clicks"}
        </span>
      </p>
      <div className="relative z-10 -mr-2">
        <RowActions link={link} />
      </div>
    </li>
  );
}

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: [value: string, label: string][];
}) {
  return (
    <div className="relative">
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-11 max-w-48 cursor-pointer appearance-none truncate rounded-lg border border-input bg-card pt-[0.15em] pr-10 pl-3.5 font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/60"
      >
        {options.map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
      />
    </div>
  );
}

export function LinksBrowser({
  links,
  limit,
  filters = false,
  truncated = false,
}: {
  links: LinkItem[];
  /** Shows only this many until something is searched. */
  limit?: number;
  filters?: boolean;
  truncated?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [state, setState] = useState<keyof typeof states>("all");
  const [order, setOrder] = useState<keyof typeof orders>("newest");
  const [chosen, setChosen] = useState("");
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const wanted = words.length > 0;
  const tags = [...new Set(links.flatMap((link) => link.tags))].sort((a, b) => a.localeCompare(b));
  // The chosen tag may have just been removed from its last link.
  const tag = tags.includes(chosen) ? chosen : "";

  const found = links.filter(
    (link) =>
      (state === "all" || (link.state === "on") === (state === "on")) &&
      (!tag || link.tags.includes(tag)) &&
      words.every((word) =>
        [link.code, link.destination, ...link.tags].some((text) => text.toLowerCase().includes(word)),
      ),
  );
  if (order === "clicks") found.sort((a, b) => b.clicks - a.clicks);
  const shown = limit && !wanted ? found.slice(0, limit) : found;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 basis-64">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            aria-label="Search links"
            placeholder="Search by name, address or tag"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="h-11 bg-card pl-10 text-base md:text-base dark:bg-card"
          />
        </div>
        {filters ? (
          <>
            <div role="group" aria-label="Show" className="flex rounded-lg bg-muted p-1">
              {Object.entries(states).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={value === state}
                  onClick={() => setState(value as keyof typeof states)}
                  className="min-h-9 rounded-md px-3.5 pt-[0.2em] font-semibold text-muted-foreground transition-colors duration-150 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/60 aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-xs dark:aria-pressed:bg-accent"
                >
                  {label}
                </button>
              ))}
            </div>
            {tags.length > 0 ? (
              <Select
                label="Tag"
                value={tag}
                onChange={setChosen}
                options={[["", "All tags"], ...tags.map((name): [string, string] => [name, name])]}
              />
            ) : null}
            <Select
              label="Order"
              value={order}
              onChange={(value) => setOrder(value as keyof typeof orders)}
              options={Object.entries(orders)}
            />
          </>
        ) : null}
      </div>

      <p role="status" className="sr-only">
        {wanted || tag || state !== "all" ? `${found.length} links found` : null}
      </p>
      {shown.length > 0 ? (
        <ul className="mt-3 divide-y overflow-hidden rounded-xl border bg-card shadow-card">
          {shown.map((link) => (
            <Row key={link.id} link={link} />
          ))}
        </ul>
      ) : (
        <div className="mt-3 rounded-xl border border-dashed border-input px-5 py-12 text-center">
          <p className="text-lg font-bold">No links match</p>
          <p className="mt-1 text-muted-foreground">
            {wanted
              ? `Nothing here contains “${query.trim()}”.`
              : tag
                ? `No link tagged “${tag}” is ${state} right now.`
                : `No link is ${state} right now.`}
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setState("all");
              setChosen("");
            }}
            className={buttonVariants({ variant: "outline", className: "mt-4" })}
          >
            Show all links
          </button>
        </div>
      )}
      {truncated ? (
        <p className="mt-3 text-sm text-muted-foreground">Showing and searching your {links.length} newest links.</p>
      ) : null}
    </div>
  );
}
