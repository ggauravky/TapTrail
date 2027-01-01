"use client";

import { Lock } from "lucide-react";
import Link from "next/link";
import { useOptimistic, useRef, useTransition } from "react";
import { leadsTo, RowActions, stateAfter, type LinkItem } from "@/components/link-actions";
import { LocalDate } from "@/components/local-time";
import { toast } from "@/components/toaster";
import { TrailMarker } from "@/components/trail-marker";
import { answer } from "@/lib/answer";
import { deleteLinks, setLinkActive, type FormState } from "@/lib/links/actions";
import type { ListView } from "@/lib/links/list";

const number = new Intl.NumberFormat("en");
const stateNames = { on: null, blocked: "Disabled by TapTrail", off: "Off", expired: "Expired", full: "Limit reached" };

type Shown = { links: LinkItem[]; found: number };
/** `ids` is null for every link of the list, on all its pages. */
type Change = { to: "on" | "off" | "gone"; ids: ReadonlySet<string> | null };

/** What the list looks like after a change, before the server has answered. */
function after({ links, found }: Shown, { to, ids }: Change, show: ListView["show"]): Shown {
  const next =
    to === "gone"
      ? links.filter((link) => ids !== null && !ids.has(link.id))
      : links
          .map((link) => {
            if (ids !== null && !ids.has(link.id)) return link;
            const state = stateAfter(link, to === "on");
            return { ...link, state, broken: link.broken && state === "on" };
          })
          .filter((link) => show === "all" || (show === "broken" ? link.broken : (link.state === "on") === (show === "on")));
  return { links: next, found: ids === null && next.length === 0 ? 0 : found - (links.length - next.length) };
}

/**
 * Changes show at once. When the server refuses or does not answer, React puts the
 * old list back by itself, and a message says so.
 */
export function useLinkChanges(list: Shown, show: ListView["show"] = "all") {
  const [shown, change] = useOptimistic(list, (now: Shown, next: Change) => after(now, next, show));
  const [, start] = useTransition();
  /** Takes the focus when the row that had it is gone. */
  const region = useRef<HTMLDivElement>(null);
  const run = (next: Change, about: string, work: () => Promise<FormState>, failed?: () => void) => {
    start(async () => {
      change(next);
      const reply = await answer(work());
      if (reply.ok) return void (reply.message && toast(reply.message));
      toast(`${about} back as before. ${reply.message ?? ""}`.trim(), "error");
      failed?.();
    });
    if (next.to === "gone") setTimeout(() => region.current?.focus({ preventScroll: true }), 0);
  };
  return {
    shown,
    region,
    run,
    onToggle: (link: LinkItem) => {
      const on = link.state === "off";
      run({ to: on ? "on" : "off", ids: new Set([link.id]) }, `“${link.code}” is`, () => setLinkActive(link.id, on));
    },
    onDelete: (link: LinkItem) =>
      run({ to: "gone", ids: new Set([link.id]) }, `“${link.code}” is`, () => deleteLinks([link.id])),
  };
}
type Changes = ReturnType<typeof useLinkChanges>;
type Select = { chosen: boolean; toggle: () => void };

/** `select` is only set while links are being chosen. The whole row is then a checkbox. */
function Row({ link, canEdit, select, onToggle, onDelete }: Pick<Changes, "onToggle" | "onDelete"> & { link: LinkItem; canEdit: boolean; select?: Select }) {
  const name =
    "truncate rounded-sm text-[1.0625rem] font-semibold outline-none after:absolute after:inset-0 focus-visible:after:rounded-lg focus-visible:after:ring-3 focus-visible:after:ring-ring/60 focus-visible:after:ring-inset";
  return (
    <li className="relative flex items-center gap-3 px-4 py-2 transition-colors duration-150 hover:bg-muted/50 has-[a:active]:bg-muted sm:gap-4 sm:px-5">
      {select ? (
        <input
          id={`choose-${link.id}`}
          type="checkbox"
          checked={select.chosen}
          onChange={select.toggle}
          className="size-5 shrink-0 cursor-pointer accent-trail outline-none focus-visible:ring-3 focus-visible:ring-ring/60"
        />
      ) : (
        <TrailMarker active={link.state === "on"} />
      )}
      <div className="min-w-0 flex-1 py-1">
        <p className="flex items-center gap-x-2 max-sm:flex-wrap">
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
            <span className="shrink-0 rounded-md bg-muted px-1.5 text-sm font-semibold text-muted-foreground">
              {stateNames[link.state]}
            </span>
          )}
          {link.broken ? (
            <span className="shrink-0 rounded-md bg-destructive/10 px-1.5 text-sm font-semibold text-destructive">Broken</span>
          ) : null}
        </p>
        <p className="truncate text-muted-foreground">{leadsTo(link)}</p>
        {/* On a phone the number stands here, so the name keeps its room. */}
        <p className="text-sm text-muted-foreground tabular-nums sm:hidden">
          <strong className="text-foreground">{number.format(link.clicks)}</strong> {link.clicks === 1 ? "click" : "clicks"}
        </p>
        {link.tags.length > 0 ? (
          <ul aria-label="Tags" className="mt-1 flex flex-wrap gap-1.5">
            {link.tags.map((tag) => (
              <li key={tag} className="max-w-full truncate rounded-md bg-trail-tint px-1.5 text-sm">
                {tag}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <p className="hidden w-28 text-right text-sm text-muted-foreground lg:block">
        <LocalDate iso={link.created} />
      </p>
      <p className="hidden w-20 shrink-0 text-right leading-tight font-semibold tabular-nums sm:block">
        {number.format(link.clicks)}
        <span className="block text-sm font-normal text-muted-foreground">
          {link.clicks === 1 ? "click" : "clicks"}
        </span>
      </p>
      {select ? null : (
        <div className="relative z-10 -mr-2">
          <RowActions link={link} canEdit={canEdit} onToggle={() => onToggle(link)} onDelete={() => onDelete(link)} />
        </div>
      )}
    </li>
  );
}

export function LinkRows({
  links,
  canEdit,
  select,
  onToggle,
  onDelete,
}: Pick<Changes, "onToggle" | "onDelete"> & { links: LinkItem[]; canEdit: boolean; select?: (link: LinkItem) => Select }) {
  return (
    <ul className="divide-y overflow-hidden rounded-xl border bg-card shadow-card">
      {links.map((link) => (
        <Row key={link.id} link={link} canEdit={canEdit} select={select?.(link)} onToggle={onToggle} onDelete={onDelete} />
      ))}
    </ul>
  );
}

/** The newest links on the dashboard. */
export function RecentLinks({ links, canEdit }: { links: LinkItem[]; canEdit: boolean }) {
  const { shown, region, onToggle, onDelete } = useLinkChanges({ links, found: links.length });
  return (
    <div ref={region} tabIndex={-1} className="outline-none">
      <LinkRows links={shown.links} canEdit={canEdit} onToggle={onToggle} onDelete={onDelete} />
    </div>
  );
}
