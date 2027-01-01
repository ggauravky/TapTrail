"use client";

import { ChevronLeft, ChevronRight, FolderInput, ListChecks, Power, QrCode, Search, Trash2 } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { DeleteDialog, type LinkItem } from "@/components/link-actions";
import { LinkRows, useLinkChanges } from "@/components/link-rows";
import { toast } from "@/components/toaster";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { CodeLink } from "@/components/zip-dialog";
import { answer } from "@/lib/answer";
import type { CampaignChoice } from "@/lib/campaigns/queries";
import { deleteLinks, linksForCodes, moveLinks, turnOffLinks, type Chosen } from "@/lib/links/actions";
import { BULK_LIMIT, cleanSearch, everything, isFiltered, listPath, orders, PAGE_SIZE, sameLinks, shows, type ListView } from "@/lib/links/list";
import type { LinksPage } from "@/lib/links/queries";
import { cn } from "cn";

const number = new Intl.NumberFormat("en");
/** Typing asks the server only after a pause of this length. */
const PAUSE_MS = 300;

const countOf = (links: number) => `${number.format(links)} ${links === 1 ? "link" : "links"}`;

/** Loaded when it is first opened, because it brings everything that draws codes. */
const ZipDialog = dynamic(() => import("@/components/zip-dialog"), { ssr: false });

/** Links chosen one by one, also on other pages, or all that the list finds. */
type Marked = { all: boolean; links: ReadonlyMap<string, CodeLink> };
const nothing: Marked = { all: false, links: new Map() };

/** What a window or a request is about. It stays the same while the list behind it moves on. */
type Wanted = { chosen: Chosen; count: number; unseen: boolean };

/** Stays in view at the bottom while links are chosen. */
function ChosenBar({
  marked,
  view,
  links,
  found,
  campaigns,
  canEdit,
  onMark,
  onTurnOff,
  onMove,
  onDelete,
}: {
  marked: Marked;
  view: ListView;
  links: LinkItem[];
  found: number;
  campaigns: CampaignChoice[];
  canEdit: boolean;
  onMark: (marked: Marked) => void;
  onMove: (wanted: Wanted, campaignId: string) => void;
  onTurnOff: (wanted: Wanted) => void;
  onDelete: (wanted: Wanted, typed: string) => void;
}) {
  const [asking, setAsking] = useState<{ what: "off" | "delete" | "move"; wanted: Wanted; open: boolean } | null>(null);
  const [zip, setZip] = useState<{ links: CodeLink[]; open: boolean } | null>(null);
  const [into, setInto] = useState(campaigns[0]?.id ?? "");
  const [collecting, collect] = useTransition();
  const count = marked.all ? found : marked.links.size;
  const none = count === 0;
  const pageChosen = marked.all || links.every((link) => marked.links.has(link.id));
  const more = found > links.length;
  const wanted = (): Wanted => ({
    chosen: marked.all ? view : [...marked.links.keys()],
    count,
    unseen: count > PAGE_SIZE || (marked.all ? more : [...marked.links.keys()].some((id) => !links.some((link) => link.id === id))),
  });
  const next = !pageChosen
    ? { label: more ? "Choose page" : "Choose all", mark: { all: false, links: new Map([...marked.links, ...links.map((link) => [link.id, link] as const)]) } }
    : more && !marked.all
      ? { label: `Choose all ${number.format(found)}`, mark: { all: true, links: new Map() } }
      : { label: "Choose none", mark: nothing };

  const turnOff = () => {
    const now = wanted();
    if (now.unseen) setAsking({ what: "off", wanted: now, open: true });
    else onTurnOff(now);
  };
  const download = () => {
    if (count > BULK_LIMIT) return toast(`One file holds up to ${BULK_LIMIT} QR codes. Choose fewer links.`, "error");
    if (!marked.all) return setZip({ links: [...marked.links.values()], open: true });
    collect(async () => {
      const reply = await answer(linksForCodes(view));
      if ("links" in reply && reply.links) setZip({ links: reply.links, open: true });
      else toast(reply.message ?? "The links could not be loaded. Try again.", "error");
    });
  };
  const close = () => setAsking((now) => now && { ...now, open: false });

  return (
    <div
      role="group"
      aria-label="Chosen links"
      className="sticky bottom-3 z-20 mt-3 flex flex-wrap items-center gap-2 rounded-xl border bg-popover p-2 pl-4 shadow-float"
    >
      <p role="status" className="mr-auto font-semibold tabular-nums">
        {none ? "Choose links" : `${number.format(count)} chosen`}
      </p>
      <Button variant="ghost" onClick={() => onMark(next.mark)}>
        {next.label}
      </Button>
      <div className="flex gap-2 max-sm:grid max-sm:w-full max-sm:grid-cols-2 max-sm:*:px-2">
        <Button variant="outline" disabled={none || collecting} onClick={download}>
          <QrCode aria-hidden="true" />
          <span>
            <span className="max-sm:hidden">Download </span>QR<span className="max-sm:sr-only"> codes</span>
          </span>
        </Button>
        {canEdit ? (
          <>
            {campaigns.length > 0 ? (
              <Button variant="outline" disabled={none} onClick={() => setAsking({ what: "move", wanted: wanted(), open: true })}>
                <FolderInput aria-hidden="true" />
                Campaign
              </Button>
            ) : null}
            <Button variant="outline" disabled={none} onClick={turnOff}>
              <Power aria-hidden="true" />
              Turn off
            </Button>
            <Button variant="destructive" disabled={none} onClick={() => setAsking({ what: "delete", wanted: wanted(), open: true })}>
              <Trash2 aria-hidden="true" />
              Delete
            </Button>
          </>
        ) : null}
      </div>
      {zip ? <ZipDialog links={zip.links} open={zip.open} onClose={() => setZip({ ...zip, open: false })} /> : null}
      {asking ? (
        <>
          <DeleteDialog
            title={`Delete ${countOf(asking.wanted.count)}?`}
            about={asking.wanted.unseen ? "Some of them are on other pages of your list." : undefined}
            many={asking.wanted.count > 1}
            confirm={asking.wanted.unseen ? asking.wanted.count : undefined}
            run={(typed) => onDelete(asking.wanted, typed)}
            open={asking.open && asking.what === "delete"}
            onOpenChange={close}
          />
          <Dialog open={asking.open && asking.what === "move"} onOpenChange={close}>
            <DialogContent title="Put in a campaign" description={`${countOf(asking.wanted.count)}${asking.wanted.unseen ? ", some of them on other pages of your list" : ""}. All their clicks go with them.`}>
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  close();
                  onMove(asking.wanted, into);
                }}
                className="space-y-4"
              >
                <Select
                  label="Campaign"
                  value={into}
                  onChange={setInto}
                  options={[["", "No campaign"], ...campaigns.map(({ id, name }): [string, string] => [id, name])]}
                  className="h-12 w-full max-w-none"
                />
                <Button type="submit" size="lg" className="w-full">
                  Move links
                </Button>
              </form>
            </DialogContent>
          </Dialog>
          <Dialog open={asking.open && asking.what === "off"} onOpenChange={close}>
            <DialogContent
              title={`Turn off ${countOf(asking.wanted.count)}?`}
              description="Some of them are on other pages of your list. Visitors cannot open them until you turn each one on again."
            >
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Button variant="outline" size="lg" onClick={close}>
                  Cancel
                </Button>
                <Button
                  size="lg"
                  onClick={() => {
                    close();
                    onTurnOff(asking.wanted);
                  }}
                >
                  Turn off
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </>
      ) : null}
    </div>
  );
}

/**
 * All links of a person, one page at a time. The server searches, filters and sorts,
 * and the address of the page says what is shown. The router drops answers that a
 * newer request has overtaken.
 */
export function LinksBrowser({
  page,
  view,
  campaigns,
  canEdit,
}: {
  page: LinksPage;
  view: ListView;
  campaigns: CampaignChoice[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [loading, load] = useTransition();
  /** What was asked for last, so buttons react before the links are there. */
  const [asked, setAsked] = useOptimistic(view);
  const [query, setQuery] = useState(view.q);
  /** The last search this box sent. An address with another one came from elsewhere, such as the back button. */
  const [sent, setSent] = useState(view.q);
  const [seen, setSeen] = useState(view);
  /** The links being chosen, or null while nothing is being chosen. */
  const [marked, setMarked] = useState<Marked | null>(null);
  const { shown, region, run, onToggle, onDelete } = useLinkChanges(page, view.show);
  const pause = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(pause.current), []);

  if (listPath(seen) !== listPath(view)) {
    setSeen(view);
    // Links that a new filter hides must not stay chosen.
    if (marked && !sameLinks(seen, view)) setMarked(nothing);
    if (view.q !== sent) {
      setSent(view.q);
      setQuery(view.q);
    }
  }

  const go = (change: Partial<ListView>, typing = false) => {
    clearTimeout(pause.current);
    const next = { ...asked, q: cleanSearch(query), page: 1, ...change };
    if (listPath(next) === listPath(asked)) return;
    setSent(next.q);
    load(() => {
      setAsked(next);
      // Typing changes one entry of the history, everything else adds one.
      router[typing ? "replace" : "push"](listPath(next), { scroll: "page" in change });
    });
  };
  const search = (text: string) => {
    setQuery(text);
    clearTimeout(pause.current);
    pause.current = setTimeout(() => go({ q: cleanSearch(text) }, true), PAUSE_MS);
  };
  const reset = () => {
    setQuery("");
    go({ ...everything, sort: asked.sort });
  };
  const toggle = (link: LinkItem) => {
    if (!marked) return;
    const links = new Map(marked.all ? shown.links.map((other) => [other.id, other] as const) : marked.links);
    if (!links.delete(link.id)) links.set(link.id, link);
    setMarked({ all: false, links });
  };
  /** The bar closes at once, and comes back with the same links when it did not work. */
  const bulk = (to: "off" | "gone", { chosen, count }: Wanted, work: () => ReturnType<typeof deleteLinks>) => {
    const before = marked;
    setMarked(null);
    run({ to, ids: Array.isArray(chosen) ? new Set(chosen) : null }, count === 1 ? "The link is" : "The links are", work, () => setMarked(before));
  };

  /** Nothing in a row changes at once, so the list only waits for the answer. */
  const move = ({ chosen, count }: Wanted, campaignId: string) => {
    const before = marked;
    setMarked(null);
    load(async () => {
      const reply = await answer(moveLinks(chosen, count, campaignId));
      if (reply.message) toast(reply.message, reply.ok ? "done" : "error");
      if (!reply.ok) setMarked(before);
    });
  };

  const tags = asked.tag && !page.tags.includes(asked.tag) ? [asked.tag, ...page.tags] : page.tags;
  const filtered = isFiltered(view);
  const first = (page.page - 1) * PAGE_SIZE + 1;
  const pageLink = (to: number, label: string, icon: React.ReactNode, enabled: boolean) => {
    const className = buttonVariants({ variant: "outline", className: "min-w-11" });
    return enabled ? (
      <Link
        href={listPath({ ...view, page: to })}
        prefetch={false}
        aria-label={label}
        className={className}
        onNavigate={(event) => {
          event.preventDefault();
          go({ page: to });
        }}
      >
        {icon}
      </Link>
    ) : (
      <span aria-hidden="true" className={cn(className, "pointer-events-none opacity-40")}>
        {icon}
      </span>
    );
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <form
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            go({}, true);
          }}
          className="relative min-w-0 flex-1 basis-64"
        >
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            aria-label="Search links"
            placeholder="Search by name, address or tag"
            value={query}
            maxLength={100}
            onChange={(event) => search(event.target.value)}
            className="h-11 bg-card pl-10 text-base md:text-base dark:bg-card"
          />
        </form>
        <div role="group" aria-label="Show" className="flex rounded-full bg-muted p-1">
          {Object.entries(shows).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={value === asked.show}
              onClick={() => go({ show: value as ListView["show"] })}
              className="min-h-9 rounded-full px-3.5 font-semibold text-muted-foreground transition-colors duration-150 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/60 aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-xs dark:aria-pressed:bg-accent"
            >
              {label}
            </button>
          ))}
        </div>
        {tags.length > 0 ? (
          <Select
            label="Tag"
            value={asked.tag}
            onChange={(tag) => go({ tag })}
            options={[["", "All tags"], ...tags.map((name): [string, string] => [name, name])]}
          />
        ) : null}
        {campaigns.length > 0 ? (
          <Select
            label="Campaign"
            value={asked.campaign}
            onChange={(campaign) => go({ campaign })}
            options={[["", "All campaigns"], ...campaigns.map(({ id, name }): [string, string] => [id, name])]}
          />
        ) : null}
        <Select
          label="Order"
          value={asked.sort}
          onChange={(sort) => go({ sort: sort as ListView["sort"] })}
          options={Object.entries(orders)}
        />
        <Button variant="outline" size="lg" aria-pressed={marked !== null} onClick={() => setMarked(marked ? null : nothing)}>
          <ListChecks aria-hidden="true" />
          {marked ? "Cancel" : "Select"}
        </Button>
      </div>

      <p role="status" className="sr-only">
        {loading ? null : filtered ? `${countOf(shown.found)} found` : null}
      </p>
      <div
        ref={region}
        tabIndex={-1}
        aria-busy={loading}
        className={cn("mt-3 outline-none transition-opacity duration-150", loading && "opacity-60 delay-150")}
      >
        {shown.links.length > 0 ? (
          <LinkRows
            links={shown.links}
            canEdit={canEdit}
            onToggle={onToggle}
            onDelete={onDelete}
            select={marked ? (link) => ({ chosen: marked.all || marked.links.has(link.id), toggle: () => toggle(link) }) : undefined}
          />
        ) : (
          <div className="rounded-xl border border-dashed border-input px-5 py-12 text-center">
            <p className="text-lg font-semibold">{view.show === "broken" && !view.q && !view.tag && !view.campaign ? "No broken links" : filtered ? "No links match" : "No links here"}</p>
            {filtered ? (
              <>
                <p className="mt-1 break-words text-muted-foreground">
                  {view.q
                    ? `Nothing here contains “${view.q}”.`
                    : view.campaign
                      ? "This campaign has no such links."
                      : view.tag
                      ? `No link tagged “${view.tag}”${view.show === "all" ? "" : ` is ${view.show} right now`}.`
                      : view.show === "broken"
                        ? "TapTrail looks at the pages behind your links and lists the ones here that failed on three days."
                        : `No link is ${view.show} right now.`}
                </p>
                <Button variant="outline" onClick={reset} className="mt-4">
                  Show all links
                </Button>
              </>
            ) : null}
          </div>
        )}
      </div>
      {page.pages > 1 ? (
        <nav aria-label="Pages" className="mt-4 flex items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground tabular-nums">
            {number.format(first)} to {number.format(first + page.links.length - 1)} of {countOf(shown.found)}
          </p>
          <div className="flex items-center gap-2">
            {pageLink(page.page - 1, "Previous page", <ChevronLeft aria-hidden="true" />, page.page > 1)}
            <span className="text-sm font-semibold tabular-nums">
              Page {number.format(page.page)} of {number.format(page.pages)}
            </span>
            {pageLink(page.page + 1, "Next page", <ChevronRight aria-hidden="true" />, page.page < page.pages)}
          </div>
        </nav>
      ) : null}
      {marked && shown.links.length > 0 ? (
        <ChosenBar
          marked={marked}
          view={view}
          links={shown.links}
          found={shown.found}
          campaigns={campaigns}
          canEdit={canEdit}
          onMark={setMarked}
          onTurnOff={(wanted) => bulk("off", wanted, () => turnOffLinks(wanted.chosen, wanted.count))}
          onMove={(wanted, campaignId) => move(wanted, campaignId)}
          onDelete={(wanted, typed) => bulk("gone", wanted, () => deleteLinks(wanted.chosen, wanted.count, typed))}
        />
      ) : null}
    </div>
  );
}
