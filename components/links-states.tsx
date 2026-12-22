import { Skeleton } from "@/components/ui/skeleton";

export function ListSkeleton() {
  return (
    <div role="status" className="order-2 space-y-2 pb-10 lg:order-1 lg:border-r lg:py-8 lg:pr-6">
      <span className="sr-only">Loading your links</span>
      <Skeleton className="mb-4 h-8 w-24" />
      {[0, 1, 2, 3].map((row) => (
        <Skeleton key={row} className="h-15 w-full" />
      ))}
    </div>
  );
}

export function StatsSkeleton() {
  return (
    <div role="status" className="space-y-8 py-8">
      <span className="sr-only">Loading this link</span>
      <Skeleton className="h-10 w-3/4 max-w-md" />
      <Skeleton className="h-16 w-full max-w-lg" />
      <Skeleton className="h-72 w-full" />
    </div>
  );
}
