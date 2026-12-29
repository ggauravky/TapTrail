import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { JsonLd } from "@/components/json-ld";
import { absolute, pages, type PublicPage } from "@/lib/pages";

/** The way back to the home page, for people and for search engines. */
export function Breadcrumbs({
  page,
  within = [],
}: {
  page: Pick<PublicPage, "path" | "label">;
  /** The pages between the home page and this one. */
  within?: Pick<PublicPage, "path" | "label">[];
}) {
  const trail = [pages.home, ...within, page];
  return (
    <>
      <nav aria-label="Breadcrumb">
        <ol className="flex flex-wrap items-center gap-x-1.5 text-base text-muted-foreground">
          {trail.map(({ path, label }, at) => (
            <li key={path} className="inline-flex items-center gap-1.5">
              {at > 0 ? <ChevronRight aria-hidden="true" className="size-4 shrink-0" /> : null}
              {at < trail.length - 1 ? (
                <Link
                  href={path}
                  className="inline-flex min-h-11 items-center rounded-sm underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/60"
                >
                  {label}
                </Link>
              ) : (
                <span aria-current="page">{label}</span>
              )}
            </li>
          ))}
        </ol>
      </nav>
      <JsonLd
        data={{
          "@type": "BreadcrumbList",
          itemListElement: trail.map(({ path, label }, at) => ({
            "@type": "ListItem",
            position: at + 1,
            name: label,
            item: absolute(path),
          })),
        }}
      />
    </>
  );
}
