"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "cn";

/** Copies a text on public pages, and says so on the button itself. */
export function CopyButton({ text, label, className }: { text: string; label: string; className?: string }) {
  const [state, setState] = useState<"ready" | "copied" | "blocked">("ready");
  useEffect(() => {
    if (state === "ready") return;
    const timer = setTimeout(() => setState("ready"), 2500);
    return () => clearTimeout(timer);
  }, [state]);
  const Icon = state === "copied" ? Check : Copy;
  return (
    <button
      type="button"
      onClick={() => navigator.clipboard.writeText(text).then(() => setState("copied"), () => setState("blocked"))}
      className={cn(
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 pt-[0.1em] font-semibold transition-colors duration-150 outline-none focus-visible:ring-3 focus-visible:ring-marker",
        className,
      )}
    >
      <Icon aria-hidden="true" className="size-4.5" />
      <span aria-live="polite">{state === "copied" ? "Copied" : state === "blocked" ? "Select the text to copy" : label}</span>
    </button>
  );
}
