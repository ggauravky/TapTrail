import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { SearchBox } from "@/components/docs-search";
import { JsonLd } from "@/components/json-ld";
import { topics } from "@/lib/docs/topics";
import { absolute, pageMetadata, pages } from "@/lib/pages";

export const metadata: Metadata = pageMetadata(pages.docs);

export default function DocsHome() {
  return (
    <main id="main" className="max-w-4xl pb-20">
      <Breadcrumbs page={pages.docs} />
      <h1 className="mt-3 text-4xl leading-tight font-semibold tracking-tight sm:text-5xl">{pages.docs.title}</h1>
      <p className="mt-3 max-w-[56ch] text-lg text-pretty text-muted-foreground">
        Short guides for links, QR codes, click counts and AI assistants.
      </p>
      {/* On phones the box above the page is enough. */}
      <SearchBox large className="mt-7 hidden max-w-2xl lg:flex" />

      <div className="mt-6 divide-y">
        {topics.map(({ name, about, pages: guides }) => (
          <section key={name} className="grid gap-x-10 gap-y-3 py-8 md:grid-cols-[14rem_minmax(0,1fr)]">
            <div>
              <h2 className="text-xl font-semibold tracking-tight">{name}</h2>
              <p className="mt-1 text-pretty text-muted-foreground">{about}</p>
            </div>
            <ul className="grid grid-cols-2 gap-x-6 md:-mt-2 max-[22rem]:grid-cols-1">
              {guides.map(({ path, label }) => (
                <li key={path}>
                  <Link
                    href={path}
                    prefetch={false}
                    className="flex min-h-11 items-center rounded-sm py-1 font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/60"
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <JsonLd
        data={{
          "@type": "CollectionPage",
          name: pages.docs.title,
          description: pages.docs.description,
          url: absolute(pages.docs.path),
          hasPart: topics.flatMap((topic) =>
            topic.pages.map((page) => ({ "@type": "Article", headline: page.title, url: absolute(page.path) })),
          ),
        }}
      />
    </main>
  );
}
