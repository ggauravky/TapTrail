"use client";

import { useEffect, useState } from "react";
import { toast } from "@/components/toaster";

export function useCopy(text: string, what = "Link") {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = () =>
    navigator.clipboard.writeText(text).then(
      () => {
        setCopied(true);
        toast(`${what} copied`);
      },
      () => toast("Copying was blocked. Select the text instead.", "error"),
    );
  return [copied, copy] as const;
}
