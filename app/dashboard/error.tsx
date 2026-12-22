"use client";

import { TrailMarker } from "@/components/trail-marker";
import { Button } from "@/components/ui/button";

export default function DashboardError({ reset }: { error: Error; reset: () => void }) {
  return (
    <section role="alert" className="rounded-xl border bg-card px-5 py-14 text-center">
      <TrailMarker active={false} className="h-8 w-4" />
      <h1 className="mt-4 text-2xl font-bold tracking-tight">This page could not be loaded</h1>
      <p className="mx-auto mt-2 max-w-[50ch] text-pretty text-muted-foreground">
        Your links are safe and keep working. Check your connection, then load the page again.
      </p>
      <Button className="mt-6" onClick={reset}>
        Load again
      </Button>
    </section>
  );
}
