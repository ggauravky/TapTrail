"use client";

import { ChevronDown, ListChecks, Lock, Power, Search, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { DeleteDialog, RowActions, type LinkItem } from "@/components/link-actions";
import { LocalDate } from "@/components/local-time";
import { toast } from "@/components/toaster";
import { TrailMarker } from "@/components/trail-marker";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { deleteLinks, turnOffLinks } from "@/lib/links/actions";

const number = new Intl.NumberFormat("en");

const states = { all: "All", on: "On", off: "Off" };
const stateNames = { on: null, blocked: "Disabled by TapTrail", off: "Off", expired: "Expired", full: "Limit reached" };
const orders = { newest: "Newest first", clicks: "Most clicks" };

const countOf = (links: number) => `${number.format(links)} ${links === 1 ? "link" : "links"}`;

/** `select` is only set while links are being chosen. The whole row is then a checkbox. */
function Row({ link, select }: { link: LinkItem; select?: { chosen: boolean; toggle: () => void } }) {
  const name =
    "truncate rounded-sm text-[1.0625rem] font-bold outline-none after:absolute after:inset-0 focus-visible:after:rounded-lg focus-visible:after:ring-3 focus-visible:after:ring-ring/60 focus-visible:after:ring-inset";
  return (
    <li className="relative flex items-center gap-3 px-4 py-2 transition-colors duration-150 hover:bg-muted/50 sm:gap-4 sm:px-5">
      {select ? (
        <input
          id={`choose-${link.id}`}
          type="checkbox"
          checked={select.chosen}
          onChange={select.toggle}
          className="size-5 shrink-0 cursor-pointer accent-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/60"
        />
      ) : (
        <TrailMarker active={link.state === "on"} />
      )}
      <div className="min-w-0 flex-1 py-1">
        <p className="flex items-center gap-2">
          {/* The link covers the row; the buttons sit above it. */}
          {select ? (
            <label htmlFor={`choose-${link.id}`} className={`${name} cursor-pointer`}>
              {link.code}
            </label>
          ) : (
            <Link href={`/dashboard/links/${link.id}`} className={name}>
              {link.code}
            </Link>
          )}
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
        <LocalDate iso={link.created} />
      </p>
      <p className="shrink-0 text-right leading-tight font-bold tabular-nums sm:w-20">
        {number.format(link.clicks)}
        <span className="block text-sm font-normal text-muted-foreground">
          {link.clicks === 1 ? "click" : "clicks"}
        </span>
      </p>
      {select ? null : (
        <div className="relative z-10 -mr-2">
          <RowActions link={link} />
        </div>
      )}
    </li>
  );
}

/** Stays in view at the bottom while links are chosen. */
function ChosenBar({ ids, all, onAll, onDone }: { ids: string[]; all: boolean; onAll: () => void; onDone: () => void }) {
  const [asking, setAsking] = useState(false);
  const [pending, start] = useTransition();
  const none = ids.length === 0;
  const turnOff = () =>
    start(async () => {
      const reply = await turnOffLinks(ids).catch(() => ({ ok: false, message: "TapTrail did not answer. Try again." }));
      if (reply.message) toast(reply.message, reply.ok ? "done" : "error");
      if (reply.ok) onDone();
    });
  return (
    <div
      role="group"
      aria-label="Chosen links"
      className="sticky bottom-3 z-20 mt-3 flex flex-wrap items-center gap-2 rounded-xl border bg-popover p-2 pl-4 shadow-float"
    >
      <p role="status" className="mr-auto font-semibold tabular-nums">
        {none ? "Choose links" : `${number.format(ids.length)} chosen`}
      </p>
      <Button variant="ghost" onClick={onAll}>
        {all ? "Choose none" : "Choose all"}
      </Button>
      <div className="flex gap-2 max-sm:w-full max-sm:*:flex-1">
        <Button variant="outline" disabled={none || pending} onClick={turnOff}>
          <Power aria-hidden="true" />
          {pending ? "Saving…" : "Turn off"}
        </Button>
        <Button variant="destructive" disabled={none || pending} onClick={() => setAsking(true)}>
          <Trash2 aria-hidden="true" />
          Delete
        </Button>
      </div>
      <DeleteDialog
        title={`Delete ${countOf(ids.length)}?`}
        many={ids.length > 1}
        run={async () => {
          const reply = await deleteLinks(ids);
          if (reply.ok) onDone();
          return reply;
        }}
        open={asking}
        onOpenChange={setAsking}
      />
    </div>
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
  /** The links being chosen, or null while nothing is being chosen. */
  const [marked, setMarked] = useState<ReadonlySet<string> | null>(null);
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
  // Only what is on the screen counts, so a filter never hides something that is about to be deleted.
  const ids = marked ? shown.filter((link) => marked.has(link.id)).map((link) => link.id) : [];
  const toggle = (id: string) =>
    setMarked((before) => {
      const next = new Set(before);
      if (!next.delete(id)) next.add(id);
      return next;
    });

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
            <Button
              variant="outline"
              size="lg"
              aria-pressed={marked !== null}
              onClick={() => setMarked(marked ? null : new Set())}
            >
              <ListChecks aria-hidden="true" />
              {marked ? "Cancel" : "Select"}
            </Button>
          </>
        ) : null}
      </div>

      <p role="status" className="sr-only">
        {wanted || tag || state !== "all" ? `${found.length} links found` : null}
      </p>
      {shown.length > 0 ? (
        <ul className="mt-3 divide-y overflow-hidden rounded-xl border bg-card shadow-card">
          {shown.map((link) => (
            <Row
              key={link.id}
              link={link}
              select={marked ? { chosen: marked.has(link.id), toggle: () => toggle(link.id) } : undefined}
            />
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
      {marked && shown.length > 0 ? (
        <ChosenBar
          ids={ids}
          all={ids.length === shown.length}
          onAll={() => setMarked(new Set(ids.length === shown.length ? [] : shown.map((link) => link.id)))}
          onDone={() => setMarked(null)}
        />
      ) : null}
      {truncated ? (
        <p className="mt-3 text-sm text-muted-foreground">Showing and searching your {links.length} newest links.</p>
      ) : null}
    </div>
  );
}
