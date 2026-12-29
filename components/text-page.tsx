import Link from "next/link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { LandingHeader } from "@/components/landing-header";
import { SiteFooter } from "@/components/site-footer";
import { JsonLd } from "@/components/json-ld";
import { buttonVariants } from "@/components/ui/button";
import { absolute, pagesOf, readableDate, shareImage, type PublicPage } from "@/lib/pages";
import { site } from "@/lib/site";
import { cn } from "cn";

export const inlineLink =
  "font-semibold underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/60 rounded-sm";

export const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="mt-10 [&_li]:mt-2 [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:marker:text-muted-foreground [&_ol]:mt-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_h3]:mt-6 [&_h3]:text-xl [&_h3]:font-semibold">
    <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
    {children}
  </section>
);

/** Every column fits on a phone. A hidden one would make a comparison misleading. */
export const Table = ({ caption, head, rows }: { caption: string; head: string[]; rows: React.ReactNode[][] }) => (
  <div className="mt-5 overflow-hidden rounded-xl border">
    <table className="w-full table-fixed text-left text-[0.9375rem] leading-snug wrap-break-word sm:text-base [&_td]:px-2.5 [&_td]:py-3 [&_td]:align-top sm:[&_td]:px-4 [&_th]:px-2.5 [&_th]:py-3 [&_th]:align-top sm:[&_th]:px-4">
      <caption className="sr-only">{caption}</caption>
      <thead className="border-b bg-card">
        <tr>
          {head.map((name) => (
            <th key={name} scope="col">
              {name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y">
        {rows.map(([name, ...cells], row) => (
          <tr key={row}>
            <th scope="row" className="font-semibold">
              {name}
            </th>
            {cells.map((cell, at) => (
              <td key={at}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

/** A picture of the app itself. */
export const Shot = ({ src, width, height, alt, children, className }: { src: string; width: number; height: number; alt: string; children: React.ReactNode; className?: string }) => (
  <figure className={className}>
    {/* Already small and in WebP, so there is nothing left to optimise. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={src} width={width} height={height} alt={alt} loading="lazy" decoding="async" className="h-auto w-full rounded-xl border" />
    <figcaption className="mt-2 text-base text-muted-foreground">{children}</figcaption>
  </figure>
);

/** Below every guide: the way to try it, and the other guides. */
const GuideEnd = ({ page }: { page: PublicPage }) => (
  <aside className="mt-14 border-t pt-8">
    <Link href="/sign-up" prefetch={false} className={buttonVariants({ size: "lg", className: "px-6 text-lg" })}>
      Make a short link
    </Link>
    <h2 className="mt-10 text-2xl font-semibold tracking-tight">Other guides</h2>
    <ul className="mt-2">
      {pagesOf("guide")
        .filter(({ path }) => path !== page.path)
        .map(({ path, title }) => (
          <li key={path}>
            <Link href={path} prefetch={false} className={cn(inlineLink, "inline-flex min-h-11 items-center")}>
              {title}
            </Link>
          </li>
        ))}
    </ul>
  </aside>
);

const articleOf = (page: PublicPage) => ({
  "@type": "Article",
  headline: page.title,
  description: page.description,
  dateModified: page.changed,
  mainEntityOfPage: absolute(page.path),
  image: absolute(shareImage(page)),
  author: { "@type": "Organization", name: site.name, url: absolute("/") },
});

/** The long public texts: guides, privacy and terms. */
export function TextPage({ page, children }: { page: PublicPage; children: React.ReactNode }) {
  return (
    <>
      <LandingHeader />
      <main id="main" className="mx-auto w-full max-w-[70ch] flex-1 px-4 pt-3 pb-12 text-lg text-pretty sm:pt-6 sm:pb-16">
        <Breadcrumbs page={page} />
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">{page.title}</h1>
        <p className="mt-2 text-muted-foreground">
          Last updated on <time dateTime={page.changed}>{readableDate(page.changed)}</time>
        </p>
        {children}
        {page.kind === "guide" ? (
          <>
            <JsonLd data={articleOf(page)} />
            <GuideEnd page={page} />
          </>
        ) : null}
      </main>
      <SiteFooter />
    </>
  );
}
