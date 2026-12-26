import Link from "next/link";
import { TrailMarker } from "@/components/trail-marker";
import { buttonVariants } from "@/components/ui/button";

export default function LinkNotFound() {
  return (
    <section className="rounded-xl border bg-card px-5 py-14 text-center">
      <TrailMarker active={false} className="h-8 w-4" />
      <h1 className="mt-4 text-2xl font-bold tracking-tight">Link not found</h1>
      <p className="mx-auto mt-2 max-w-[50ch] text-pretty text-muted-foreground">
        It may have been deleted, or it belongs to another account.
      </p>
      <Link href="/dashboard/links" className={buttonVariants({ className: "mt-6" })}>
        See your links
      </Link>
    </section>
  );
}
