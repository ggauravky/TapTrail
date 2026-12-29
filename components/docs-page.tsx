import { ArrowLeft, ArrowRight, ChevronDown } from "lucide-react";
import Link from "next/link";
import { Children, Fragment, isValidElement, type ReactNode } from "react";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { DocsToc } from "@/components/docs-toc";
import { JsonLd } from "@/components/json-ld";
import { Section } from "@/components/text-page";
import { buttonVariants } from "@/components/ui/button";
import { sectionId } from "@/lib/docs/section-id";
import { neighbours } from "@/lib/docs/topics";
import { absolute, pages, readableDate, shareImage, type PublicPage } from "@/lib/pages";
import { site } from "@/lib/site";

const articleOf = (page: PublicPage) => ({
  "@type": "Article",
  headline: page.title,
  description: page.description,
  dateModified: page.changed,
  mainEntityOfPage: absolute(page.path),
  image: absolute(shareImage(page)),
  author: { "@type": "Organization", name: site.name, url: absolute("/") },
});

/** The headings of a guide, read from its sections, so the list can never differ from the page. */
const headingsOf = (children: ReactNode): { id: string; title: string }[] =>
  Children.toArray(children).flatMap((child) => {
    if (!isValidElement<{ title: string; children?: ReactNode }>(child)) return [];
    if (child.type === Fragment) return headingsOf(child.props.children);
    return child.type === Section ? [{ id: sectionId(child.props.title), title: child.props.title }] : [];
  });

const nearLink =
  "flex min-h-18 items-center gap-3 rounded-xl border px-4 py-3 transition-colors duration-150 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/60";

/** One guide. The sidebar, the search and the footer around it are in app/docs/layout.tsx. */
export function DocsPage({ page, children }: { page: PublicPage; children: ReactNode }) {
  const headings = headingsOf(children);
  const { previous, next } = neighbours(page);
  return (
    <div className="grid min-w-0 gap-x-12 xl:grid-cols-[minmax(0,1fr)_13rem]">
      <main id="main" className="min-w-0 pb-16 text-[1.0625rem] leading-relaxed text-pretty sm:text-lg xl:max-w-[70ch]">
        <Breadcrumbs page={page} within={page.kind === "app" ? [pages.docs, pages.mcp] : [pages.docs]} />
        <h1 className="mt-3 text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl">{page.title}</h1>
        <p className="mt-2 text-muted-foreground">
          Last updated on <time dateTime={page.changed}>{readableDate(page.changed)}</time>
        </p>
        <details className="group mt-6 rounded-xl border xl:hidden">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between rounded-xl px-4 font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/60 [&::-webkit-details-marker]:hidden">
            On this page
            <ChevronDown aria-hidden="true" className="size-5 text-muted-foreground transition-transform duration-200 group-open:rotate-180" />
          </summary>
          <ul className="border-t px-4 py-2">
            {headings.map(({ id, title }) => (
              <li key={id}>
                <a href={`#${id}`} className="flex min-h-11 items-center text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/60">
                  {title}
                </a>
              </li>
            ))}
          </ul>
        </details>
        {children}
        <JsonLd data={articleOf(page)} />
        <nav aria-label="Previous and next guide" className="mt-16 grid gap-3 border-t pt-8 sm:grid-cols-2">
          {previous ? (
            <Link href={previous.path} prefetch={false} rel="prev" className={nearLink}>
              <ArrowLeft aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
              <span className="min-w-0">
                <span className="block text-base text-muted-foreground">Previous</span>
                <span className="block font-medium">{previous.label}</span>
              </span>
            </Link>
          ) : null}
          {next ? (
            <Link href={next.path} prefetch={false} rel="next" className={`${nearLink} justify-end text-right sm:col-start-2`}>
              <span className="min-w-0">
                <span className="block text-base text-muted-foreground">Next</span>
                <span className="block font-medium">{next.label}</span>
              </span>
              <ArrowRight aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
            </Link>
          ) : null}
        </nav>
      </main>
      <aside className="hidden xl:block">
        <div className="sticky top-24 max-h-[calc(100dvh-7rem)] overflow-y-auto pb-8">
          <p className="mb-3 font-medium">On this page</p>
          <DocsToc items={headings} />
          <Link href="/sign-up" prefetch={false} className={buttonVariants({ variant: "outline", className: "mt-8" })}>
            Make a short link
          </Link>
        </div>
      </aside>
    </div>
  );
}
