import { ChevronLeft } from "lucide-react";
import Link from "next/link";

/** Above the title of a page that belongs under another one. */
export const BackLink = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <Link href={href} className="mb-2 -ml-1 inline-flex min-h-11 items-center gap-1 rounded-md px-1 font-semibold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/60">
    <ChevronLeft aria-hidden="true" className="size-4" /> {children}
  </Link>
);
