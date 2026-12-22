import Link from "next/link";
import { TrailMarker } from "@/components/trail-marker";

export function Wordmark({ href = "/" }: { href?: "/" | "/dashboard" }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center gap-2.5 rounded-md text-lg font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring"
    >
      <TrailMarker />
      TapTrail
    </Link>
  );
}
