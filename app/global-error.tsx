"use client";

import { captureError } from "@/lib/sentry/browser";
import { useEffect } from "react";
import "./globals.css";

/** Replaces the whole page when even the layout fails, so it brings its own document. */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    captureError(error);
  }, [error]);

  return (
    <html lang="en">
      <body className="flex min-h-svh flex-col items-center justify-center gap-6 px-4 text-center font-sans">
        <title>Something went wrong | TapTrail</title>
        <main id="main" className="max-w-md">
          <h1 className="text-title font-semibold text-balance">Something went wrong</h1>
          <p className="mt-4 text-lg text-pretty text-muted-foreground">
            This page could not be shown. Your links keep working. Try again in a moment.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            className="mt-6 h-12 cursor-pointer rounded-full bg-primary px-6 font-medium text-primary-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/60"
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
