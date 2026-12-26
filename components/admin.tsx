import { Search } from "lucide-react";
import Form from "next/form";
import Link from "next/link";
import { DeleteLink, EraseImage, LinkSwitch, UndeleteLink } from "@/components/admin-controls";
import { LocalTime } from "@/components/local-time";
import { panel } from "@/components/stats";
import { TrailMarker } from "@/components/trail-marker";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import type { AdminLink } from "@/lib/admin/queries";
import { cn } from "cn";

const number = new Intl.NumberFormat("en");

export const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : "");

export const count = (amount: number, word: string) =>
  `${number.format(amount)} ${amount === 1 ? word : `${word}s`}`;

export function PageTitle({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-6">
      <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
      {children ? <p className="mt-1 max-w-[70ch] text-pretty text-muted-foreground">{children}</p> : null}
    </div>
  );
}

/** Works as a plain GET form, so a search can be bookmarked and shared. */
export function SearchBar({
  path,
  label,
  placeholder,
  query,
  keep = {},
}: {
  path: string;
  label: string;
  placeholder: string;
  query: string;
  keep?: Record<string, string>;
}) {
  return (
    <Form action={path} className="flex min-w-0 flex-1 basis-72 gap-2">
      {Object.entries(keep).map(([name, value]) =>
        value ? <input key={name} type="hidden" name={name} value={value} /> : null,
      )}
      <div className="relative min-w-0 flex-1">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          key={query}
          type="search"
          name="q"
          aria-label={label}
          placeholder={placeholder}
          defaultValue={query}
          maxLength={200}
          className="h-11 bg-card pl-10 text-base md:text-base dark:bg-card"
        />
      </div>
      <button type="submit" className={buttonVariants({ variant: "outline", className: "h-11 sm:h-11" })}>
        Search
      </button>
    </Form>
  );
}

const address = (path: string, params: Record<string, string>) => {
  const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value)).toString();
  return (query ? `${path}?${query}` : path) as never;
};

export function Tabs({
  label,
  path,
  params,
  name,
  current,
  options,
}: {
  label: string;
  path: string;
  params: Record<string, string>;
  name: string;
  current: string;
  options: [value: string, label: string][];
}) {
  return (
    <nav aria-label={label} className="flex rounded-lg bg-muted p-1">
      {options.map(([value, text]) => (
        <Link
          key={value}
          href={address(path, { ...params, [name]: value })}
          aria-current={value === current ? "true" : undefined}
          className="flex min-h-9 items-center rounded-md px-3.5 pt-[0.2em] font-semibold text-muted-foreground transition-colors duration-150 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/60 aria-[current=true]:bg-card aria-[current=true]:text-foreground aria-[current=true]:shadow-xs dark:aria-[current=true]:bg-accent"
        >
          {text}
        </Link>
      ))}
    </nav>
  );
}

export const NextPage = ({ path, params, label }: { path: string; params: Record<string, string>; label: string }) => (
  <Link href={address(path, params)} className={buttonVariants({ variant: "outline", className: "mt-4" })}>
    {label}
  </Link>
);

export const Empty = ({ title, children }: { title: string; children?: React.ReactNode }) => (
  <div className={cn(panel, "px-5 py-12 text-center")}>
    <h2 className="text-xl font-bold">{title}</h2>
    {children ? <p className="mx-auto mt-1 max-w-md text-pretty text-muted-foreground">{children}</p> : null}
  </div>
);

export const Badge = ({ children, alert = false }: { children: React.ReactNode; alert?: boolean }) => (
  <span
    className={cn(
      "shrink-0 rounded-md px-1.5 pt-px text-sm font-semibold",
      alert ? "bg-destructive/10 text-destructive dark:bg-destructive/20" : "bg-muted text-muted-foreground",
    )}
  >
    {children}
  </span>
);

export const rowList = cn(panel, "divide-y overflow-hidden");
export const textLink =
  "rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/60";

const stateNames = {
  deleted: "Deleted",
  blocked: "Disabled",
  off: "Turned off by owner",
  expired: "Expired",
  full: "Limit reached",
};

/** What an admin needs to judge a link. The address is text on purpose: it may be harmful. */
export function LinkSummary({ link }: { link: AdminLink }) {
  return (
    <div className="flex min-w-0 flex-1 gap-3 sm:gap-4">
      <TrailMarker active={link.state === "on"} className="mt-1" />
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="min-w-0 text-[1.0625rem] font-bold break-all">{link.code}</span>
          {link.state === "on" ? null : (
            <Badge alert={link.state === "blocked"}>
              {link.state === "blocked" && !link.blocked ? "Owner blocked" : stateNames[link.state]}
            </Badge>
          )}
        </p>
        {link.image ? (
          <p>
            {link.image.erased ? (
              "Image, erased for good"
            ) : (
              // Opens only on request, since a reported picture may be hard to look at.
              <a href={`/api/images/${link.image.id}`} target="_blank" rel="noreferrer" className={cn(textLink, "underline")}>
                Look at the image
              </a>
            )}
          </p>
        ) : (
          <p className="break-all">{link.destination}</p>
        )}
        <p className="mt-1 flex flex-wrap gap-x-4 text-sm text-muted-foreground">
          <Link href={address("/admin/links", { owner: link.owner.id })} className={cn(textLink, "break-all")}>
            {link.owner.email}
          </Link>
          <span className="tabular-nums">{count(link.clicks, "click")}</span>
          <span>
            Made <LocalTime iso={link.created} />
          </span>
          {link.deleted ? (
            <span>
              Deleted by {link.deleted.byOwner ? "its owner" : "an admin"} <LocalTime iso={link.deleted.at} />
            </span>
          ) : null}
        </p>
      </div>
    </div>
  );
}

/** A deleted link has to come back before anything else can be changed. */
export const LinkControls = ({
  link,
}: {
  link: Pick<AdminLink, "id" | "code" | "state" | "blocked" | "image">;
}) => (
  <>
    {link.state !== "deleted" ? (
      <>
        <LinkSwitch id={link.id} code={link.code} blocked={link.blocked} />
        <DeleteLink id={link.id} code={link.code} />
      </>
    ) : link.image?.erased ? null : (
      <UndeleteLink id={link.id} code={link.code} />
    )}
    {link.image && !link.image.erased ? <EraseImage id={link.id} code={link.code} /> : null}
  </>
);

export const LinkRow = ({ link }: { link: AdminLink }) => (
  <li className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:gap-4 sm:px-5">
    <LinkSummary link={link} />
    <div className="flex shrink-0 flex-wrap gap-2 max-sm:pl-5.5">
      <LinkControls link={link} />
    </div>
  </li>
);

export const ListSkeleton = () => (
  <div role="status" aria-label="Loading" className="space-y-3">
    <Skeleton className="h-11 rounded-lg" />
    <Skeleton className="h-96 rounded-xl" />
  </div>
);
