"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";

export const EditorSkeleton = () => (
  <div role="status" aria-label="Loading" className="space-y-4">
    <Skeleton className="h-14 rounded-xl" />
    <div className="grid gap-6 lg:grid-cols-[18.5rem_minmax(0,1fr)] xl:grid-cols-[21rem_minmax(0,1fr)_22rem]">
      <Skeleton className="h-96 rounded-xl max-lg:hidden" />
      <Skeleton className="h-152 rounded-2xl" />
      <Skeleton className="h-152 rounded-3xl max-xl:hidden" />
    </div>
  </div>
);

/** Apart from the rest of the app, because only this page needs dragging and all the drawings. */
export const LazyEditor = dynamic(() => import("@/components/bio-editor").then((file) => file.BioEditor), { ssr: false, loading: EditorSkeleton });
