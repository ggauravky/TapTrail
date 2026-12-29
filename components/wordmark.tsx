import Link from "next/link";
import { LogoMark } from "@/components/logo-mark";

export function Wordmark({ href = "/" }: { href?: "/" | "/dashboard" | "/admin" }) {
  return (
    <Link
      href={href}
      className="group inline-flex min-h-11 shrink-0 items-center gap-2.5 rounded-md text-lg font-semibold tracking-tight outline-none focus-visible:ring-3 focus-visible:ring-ring/60"
    >
      <LogoMark />
      <span>TapTrail</span>
    </Link>
  );
}
