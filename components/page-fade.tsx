"use client";

import { useState } from "react";
import { onRouteStart } from "@/lib/route-start";

let moved = false;
if (typeof window !== "undefined") onRouteStart(() => void (moved = true));

/** Pages the router brings fade in. A page that is loaded whole paints at once. */
export function PageFade({ children }: { children: React.ReactNode }) {
  const [fades] = useState(() => moved);
  return <div className={fades ? "animate-appear" : undefined}>{children}</div>;
}
