"use client";

import { Check, Plus, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { leadsTo } from "@/components/link-actions";
import { NewLinkForm } from "@/components/new-link";
import { toast } from "@/components/toaster";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { answer } from "@/lib/answer";
import { findChoices, getChoice } from "@/lib/bio/actions";
import type { Choice } from "@/lib/bio/queries";

/** Typing asks the server only after a pause of this length. */
const PAUSE_MS = 300;

type Result = { q: string; links: Choice[]; found: number } | { q: string; error: string };

function MyLinks({ taken, onAdd }: { taken: Set<string>; onAdd: (link: Choice) => void }) {
  const [q, setQ] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  useEffect(() => {
    let old = false;
    const timer = setTimeout(async () => {
      const reply = await answer(findChoices(q));
      if (!old) setResult("links" in reply ? { q, ...reply } : { q, error: reply.message });
    }, q ? PAUSE_MS : 0);
    return () => {
      old = true;
      clearTimeout(timer);
    };
  }, [q]);

  return (
    <div>
      <div className="relative">
        <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          aria-label="Search your links"
          placeholder="Search by name, address or tag"
          value={q}
          onChange={(event) => setQ(event.target.value)}
          maxLength={200}
          className="h-12 bg-background pl-10 text-base md:text-base dark:bg-background"
        />
      </div>
      <p role="status" className="mt-3 text-sm text-muted-foreground">
        {!result || result.q !== q
          ? "Searching…"
          : "error" in result
            ? result.error
            : result.found === 0
              ? q ? "No link matches. Try fewer words." : "You have no links yet. Make one under “New address”."
              : result.found > result.links.length
                ? `The newest ${result.links.length} of ${result.found.toLocaleString("en")}. Search to find others.`
                : `${result.found} ${result.found === 1 ? "link" : "links"}`}
      </p>
      {!result ? (
        <Skeleton className="mt-2 h-64 rounded-xl" />
      ) : "links" in result && result.links.length > 0 ? (
        <ul className="relative mt-2 max-h-[45dvh] divide-y overflow-y-auto overscroll-contain rounded-xl border">
          {result.links.map((link) => {
            const added = taken.has(link.id);
            return (
              <li key={link.id} className="flex items-center gap-3 px-3 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{link.code}</span>
                  <span className="block truncate text-sm text-muted-foreground">{leadsTo(link)}</span>
                </span>
                <Button
                  variant="outline"
                  aria-label={added ? `Add ${link.code} once more. It is on the page` : `Add ${link.code}`}
                  onClick={() => onAdd(link)}
                >
                  {added ? <Check aria-hidden="true" /> : <Plus aria-hidden="true" />}
                  {added ? "Added" : "Add"}
                </Button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

const kinds = [
  { id: "mine", label: "My links" },
  { id: "new", label: "New address" },
] as const;

/** A new address becomes a short link first, with every check that has. */
export function LinkPicker({ host, taken, onAdd, onDone, start = "mine" }: { host: string; taken: Set<string>; onAdd: (link: Choice) => void; onDone?: () => void; start?: (typeof kinds)[number]["id"] }) {
  const [kind, setKind] = useState(start);
  const made = async (id: string) => {
    const link = await answer(getChoice(id));
    if (!link || "ok" in link) return toast("The link was made. Find it under “My links”.");
    onAdd(link);
    onDone?.();
  };
  return (
    <>
        <fieldset className="mb-5 grid grid-cols-2 gap-1 rounded-full bg-muted p-1">
          <legend className="sr-only">Which link</legend>
          {kinds.map(({ id, label }) => (
            <label
              key={id}
              className="relative flex min-h-11 cursor-pointer items-center justify-center rounded-full font-semibold text-muted-foreground transition-colors duration-150 has-checked:bg-card has-checked:text-foreground has-checked:shadow-card has-focus-visible:ring-3 has-focus-visible:ring-ring/60"
            >
              <input type="radio" name="from" checked={kind === id} onChange={() => setKind(id)} className="sr-only" />
              {label}
            </label>
          ))}
        </fieldset>
        {kind === "mine" ? <MyLinks taken={taken} onAdd={onAdd} /> : <NewLinkForm key={taken.size} host={host} onMade={(id) => void made(id)} />}
    </>
  );
}

export function AddLinkDialog({ title, text, open, onOpenChange, ...picker }: {
  start?: (typeof kinds)[number]["id"];
  title: string;
  text?: string;
  host: string;
  taken: Set<string>;
  onAdd: (link: Choice) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={title} description={text}>
        <LinkPicker {...picker} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}
