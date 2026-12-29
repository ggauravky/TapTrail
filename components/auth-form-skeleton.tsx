import { cn } from "cn";
import { Skeleton } from "@/components/ui/skeleton";

/** The place of Clerk's form until its script is there, in the same size, so nothing moves when it comes. */
export function AuthFormSkeleton({ signUp = false }: { signUp?: boolean }) {
  return (
    <div
      role="status"
      className={cn(
        "flex w-[min(25rem,calc(100vw-2.5rem))] flex-col overflow-hidden rounded-xl border bg-muted shadow-card",
        signUp ? "h-[36.75rem] sm:h-[35.625rem]" : "h-[30.5rem]",
      )}
    >
      <span className="sr-only">Loading the form</span>
      <div className="flex flex-1 flex-col rounded-b-xl bg-card px-10 pt-8 pb-8">
        <Skeleton className="mx-auto h-6 w-44" />
        <Skeleton className="mx-auto mt-3 h-4 w-56 max-w-full" />
        <Skeleton className="mt-8 h-8" />
        <div className="mt-7 border-t" />
        <Skeleton className="mt-9 h-4 w-24" />
        <Skeleton className="mt-2.5 h-8" />
        {signUp ? (
          <>
            <Skeleton className="mt-7 h-4 w-20" />
            <Skeleton className="mt-2.5 h-8" />
          </>
        ) : null}
        <Skeleton className="mt-auto h-8" />
      </div>
      <div className="h-[7.875rem]" />
    </div>
  );
}
