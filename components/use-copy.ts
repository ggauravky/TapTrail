"use client";

import { useEffect, useState } from "react";
import { toast } from "@/components/toaster";

export function useCopy(url: string) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = () =>
    navigator.clipboard.writeText(url).then(
      () => {
        setCopied(true);
        toast("Link copied");
      },
      () => toast("Copying was blocked. Select the link instead.", "error"),
    );
  return [copied, copy] as const;
}
