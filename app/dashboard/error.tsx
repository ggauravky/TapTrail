"use client";

import { Button } from "@/components/ui/button";

export default function DashboardError({ reset }: { error: Error; reset: () => void }) {
  return (
    <section role="alert" className="py-10">
      <h1 className="text-2xl font-semibold">Your links could not be loaded</h1>
      <p className="mt-2 max-w-[56ch] text-muted-foreground">
        The links themselves are safe. Check your connection and load them again.
      </p>
      <Button className="mt-6 h-11 px-5" onClick={reset}>
        Load again
      </Button>
    </section>
  );
}
