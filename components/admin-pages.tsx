import Link from "next/link";
import { Badge, count, textLink } from "@/components/admin";
import { ErasePhoto, PageSwitch } from "@/components/admin-controls";
import { LocalTime } from "@/components/local-time";
import { TrailMarker } from "@/components/trail-marker";
import type { AdminPage } from "@/lib/admin/pages";
import { bioPath } from "@/lib/bio/paths";
import { cn } from "cn";

const stateNames = { offline: "Not published", blocked: "Disabled", "owner-blocked": "Owner blocked", "owner-deleted": "Owner deleted" };

/** What an admin needs to judge a page, also while nobody else can open it. */
export function PageSummary({ page }: { page: AdminPage }) {
  return (
    <div className="flex min-w-0 flex-1 gap-3 sm:gap-4">
      <TrailMarker active={page.state === "online"} className="mt-1" />
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {page.state === "online" ? (
            <a href={bioPath(page.name)} target="_blank" rel="noreferrer" className={cn(textLink, "text-[1.0625rem] font-semibold break-all underline")}>
              @{page.name}
            </a>
          ) : (
            <>
              <span className="text-[1.0625rem] font-semibold break-all">@{page.name}</span>
              <Badge alert={page.state !== "offline"}>{stateNames[page.state]}</Badge>
            </>
          )}
        </p>
        {page.title ? <p className="font-medium break-words" dir="auto">{page.title}</p> : null}
        {page.about ? <p className="max-w-[75ch] break-words" dir="auto">{page.about}</p> : null}
        {page.photo ? (
          <p>
            {/* Opens only on request, since a reported picture may be hard to look at. */}
            <a href={`/api/bio/photo/${page.photo}`} target="_blank" rel="noreferrer" className={cn(textLink, "underline")}>Look at the photo</a>
          </p>
        ) : null}
        <p className="mt-1 flex flex-wrap gap-x-4 text-sm text-muted-foreground">
          <Link href={`/admin/users/${encodeURIComponent(page.owner.id)}`} className={cn(textLink, "break-all")}>{page.owner.email}</Link>
          <span>Made <LocalTime iso={page.created} /></span>
          {page.earlier.length > 0 ? <span className="break-all">Before: {page.earlier.map((name) => `@${name}`).join(", ")}</span> : null}
        </p>
        {page.pictures.length > 0 ? (
          <ul aria-label="Pictures on cards" className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-2">
            {page.pictures.map((id, at) => (
              <li key={id} className="flex items-center gap-1">
                <a href={`/api/bio/photo/${id}`} target="_blank" rel="noreferrer" className={cn(textLink, "underline")}>Look at picture {at + 1}</a>
                <ErasePhoto id={id} name={page.name} label={`Erase picture ${at + 1}`} />
              </li>
            ))}
          </ul>
        ) : null}
        {page.texts.length > 0 ? (
          <details className="mt-2">
            <summary className="min-h-8 w-fit cursor-pointer rounded-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/60">{count(page.texts.length, "text")}</summary>
            <ul className="mt-2 max-w-[75ch] space-y-2 border-l-2 pl-3 text-sm">
              {page.texts.map((text) => <li key={text} dir="auto" className="break-words whitespace-pre-line">{text}</li>)}
            </ul>
          </details>
        ) : null}
        {page.items.length > 0 ? (
          <details className="mt-2">
            <summary className="min-h-8 w-fit cursor-pointer rounded-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/60">
              {count(page.items.length, "link")}
            </summary>
            <ul className="mt-2 space-y-2 border-l-2 pl-3">
              {page.items.map((item) => (
                <li key={item.code} className="text-sm">
                  <span className="font-semibold break-words" dir="auto">{item.title}</span>{item.hidden ? " (hidden)" : ""}
                  <span className="block break-all text-muted-foreground">{item.code} leads to {item.destination}</span>
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </div>
    </div>
  );
}

export const PageControls = ({ page }: { page: AdminPage }) => (
  <>
    <PageSwitch id={page.id} name={page.name} blocked={page.blocked} />
    {page.photo ? <ErasePhoto id={page.photo} name={page.name} /> : null}
  </>
);
