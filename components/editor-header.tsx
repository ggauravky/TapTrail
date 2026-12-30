import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { appHost } from "@/lib/links/short-url";
import { cn } from "cn";

/** The top of every QR page of a link: the way back, which link it is, and the two kinds of work. */
export function EditorHeader({
  id,
  code,
  title,
  open,
  back = { href: `/dashboard/links/${id}`, label: "Back to the link" },
}: {
  id: string;
  code: string;
  title: string;
  open: "code" | "designs";
  back?: { href: string; label: string };
}) {
  const pages = [
    { key: "code", href: `/dashboard/links/${id}/qr`, label: "QR code" },
    { key: "designs", href: `/dashboard/links/${id}/qr/designs`, label: "Templates" },
  ] as const;
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 sm:mb-8">
      <div className="flex min-w-0 items-start gap-3">
        <Link
          href={back.href as never}
          aria-label={back.label}
          title={back.label}
          className={cn(buttonVariants({ variant: "outline", size: "icon" }), "shrink-0")}
        >
          <ArrowLeft aria-hidden="true" />
        </Link>
        <div className="min-w-0">
          <h1 className="text-2xl leading-tight font-semibold tracking-tight sm:text-4xl">{title}</h1>
          <p className="truncate text-muted-foreground">
            {appHost()}/<strong className="font-semibold text-foreground">{code}</strong>
          </p>
        </div>
      </div>
      <nav aria-label="QR code and templates" className="flex rounded-full bg-muted p-1 max-sm:w-full">
        {pages.map(({ key, href, label }) => (
          <Link
            key={key}
            href={href as never}
            aria-current={key === open ? "page" : undefined}
            className="flex min-h-10 flex-1 items-center justify-center rounded-full px-4 font-semibold whitespace-nowrap text-muted-foreground transition-colors duration-150 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/60 aria-[current=page]:bg-card aria-[current=page]:text-foreground aria-[current=page]:shadow-xs dark:aria-[current=page]:bg-accent"
          >
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
