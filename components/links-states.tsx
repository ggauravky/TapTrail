import { NewLinkButton } from "@/components/new-link";
import { MessagePanel } from "@/components/message-panel";
import { MissingLinks } from "@/components/missing-links";
import { Skeleton } from "@/components/ui/skeleton";
import { imagesOn } from "@/lib/images/limits";
import { appHost } from "@/lib/links/short-url";
import { canEdit, type Space } from "@/lib/teams/space";

export function NoLinks({ space }: { space: Space }) {
  if (space.team) {
    const edit = canEdit(space);
    return (
      <MessagePanel
        heading="h2"
        title="This team has no links yet"
        text={edit ? "Everyone in the team sees the links you make here, and editors can change them." : "They show up here as soon as an editor of the team makes one."}
      >
        {edit ? <NewLinkButton host={appHost()} images={imagesOn()} label="Shorten a link" /> : null}
      </MessagePanel>
    );
  }
  return (
    <MessagePanel
      heading="h2"
      title="Mark your first trail"
      text="Shorten an address, share it, and see here how people reached it."
    >
      <NewLinkButton host={appHost()} images={imagesOn()} label="Shorten a link" />
      <MissingLinks />
    </MessagePanel>
  );
}

const Loading = ({ children }: { children: React.ReactNode }) => (
  <div className="space-y-6">
    <p role="status" className="sr-only">
      Loading
    </p>
    {children}
  </div>
);

const Strip = () => (
  <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border lg:grid-cols-4">
    {[0, 1, 2, 3].map((cell) => (
      <div key={cell} className="space-y-2.5 bg-card p-4 sm:p-5">
        <Skeleton className="h-5 w-24" />
        <Skeleton className="h-8 w-20" />
        <Skeleton className="h-4 w-32 max-w-full" />
      </div>
    ))}
  </div>
);

const Rows = () => (
  <div className="divide-y rounded-xl border bg-card shadow-card">
    {[0, 1, 2, 3, 4].map((row) => (
      <div key={row} className="flex items-center gap-4 px-5 py-4">
        <Skeleton className="h-5 w-2.5 rounded-[2px]" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-4 w-56 max-w-full" />
        </div>
        <Skeleton className="h-8 w-12" />
      </div>
    ))}
  </div>
);

export const DashboardSkeleton = () => (
  <Loading>
    <Strip />
    <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <Skeleton className="h-80 rounded-xl" />
      <Skeleton className="h-80 rounded-xl" />
    </div>
    <Rows />
  </Loading>
);

export const LinksSkeleton = () => (
  <Loading>
    <Skeleton className="h-11 rounded-full" />
    <Rows />
  </Loading>
);

/** One link: its name, where it leads, the buttons, then the numbers. */
export const LinkSkeleton = () => (
  <Loading>
    <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
      <div>
        <Skeleton className="my-3 h-5 w-36" />
        <Skeleton className="mt-1 h-8 w-64 max-w-full sm:h-10" />
        <Skeleton className="mt-5 mb-3 h-5 w-72 max-w-full" />
      </div>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <Skeleton className="h-11 rounded-full max-sm:col-span-2 sm:h-10 sm:w-32" />
        {["w-34", "w-26", "w-20", "w-26", "w-26"].map((width, button) => (
          <Skeleton key={button} className={`h-11 rounded-full sm:h-10 max-sm:w-auto ${width}`} />
        ))}
      </div>
    </div>
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <Skeleton className="h-8 w-28" />
        <Skeleton className="h-12 w-72 max-w-full rounded-full" />
      </div>
      <Strip />
      <Skeleton className="h-96 rounded-xl" />
    </div>
  </Loading>
);

const Heading = () => (
  <div className="flex flex-wrap items-end justify-between gap-3">
    <div className="flex items-start gap-3">
      <Skeleton className="size-11 rounded-lg" />
      <div className="space-y-2">
        <Skeleton className="h-8 w-52" />
        <Skeleton className="h-5 w-40" />
      </div>
    </div>
    <Skeleton className="h-12 w-56 rounded-lg max-sm:w-full" />
  </div>
);

/** The same places as the editor, so nothing moves when it arrives. */
export const EditorSkeleton = () => (
  <Loading>
    <Heading />
    <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-6">
      <Skeleton className="h-[38rem] rounded-xl max-lg:h-[8.25rem] lg:order-2" />
      <Skeleton className="h-[60rem] rounded-xl" />
    </div>
  </Loading>
);

export const DesignsSkeleton = () => (
  <Loading>
    <Heading />
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
      {[0, 1, 2, 3, 4, 5, 6].map((card) => (
        <Skeleton key={card} className="h-72 rounded-xl" />
      ))}
    </div>
  </Loading>
);

export const StatsSkeleton = () => (
  <Loading>
    <Strip />
    <Skeleton className="h-80 rounded-xl" />
    <div className="grid gap-4 lg:grid-cols-3">
      <Skeleton className="h-56 rounded-xl" />
      <Skeleton className="h-56 rounded-xl" />
      <Skeleton className="h-56 rounded-xl" />
    </div>
  </Loading>
);
