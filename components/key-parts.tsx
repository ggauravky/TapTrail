"use client";

import { Check, Copy, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCopy } from "@/components/use-copy";

export function KeyMark() {
  return (
    <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-trail-tint text-trail">
      <KeyRound aria-hidden="true" className="size-5" />
    </span>
  );
}

export function CopyRow({ label, text, what }: { label: string; text: string; what: string }) {
  const [copied, copy] = useCopy(text, what);
  return (
    <div>
      <p className="font-semibold">{label}</p>
      <div className="mt-1 flex items-start gap-2">
        <code className="min-h-11 min-w-0 flex-1 rounded-lg border bg-background px-3 py-2.5 text-sm break-all sm:min-h-10 sm:py-2">
          {text}
        </code>
        <Button variant="outline" size="icon" onClick={copy} aria-label={copied ? `${what} copied` : `Copy ${what.toLowerCase()}`}>
          {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
        </Button>
      </div>
    </div>
  );
}
