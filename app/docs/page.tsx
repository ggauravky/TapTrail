import type { Metadata } from "next";
import Link from "next/link";
import { AppPicker } from "@/components/app-picker";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { SearchBox } from "@/components/docs-search";
import { JsonLd } from "@/components/json-ld";
import { siteUrl } from "@/lib/app-url";
import { topics } from "@/lib/docs/topics";
import { absolute, pageMetadata, pages } from "@/lib/pages";

export const metadata: Metadata = pageMetadata(pages.docs);

const endpoint = new URL("/api/mcp", siteUrl()).href;

export default function DocsHome() {
  return (
    <main id="main" className="pb-20">
      <Breadcrumbs page={pages.docs} />
      <h1 className="mt-3 text-4xl leading-tight font-semibold tracking-tight sm:text-5xl">{pages.docs.title}</h1>
      <p className="mt-3 max-w-[56ch] text-lg text-pretty text-muted-foreground">
        Short guides for links, QR codes, click counts and AI assistants.
      </p>
      {/* On phones the box above the page is enough. */}
      <SearchBox large className="mt-7 hidden max-w-2xl lg:flex" />

      <div className="mt-12 grid gap-4 sm:grid-cols-2">
        {topics.map(({ name, about, pages: guides }) => (
          <section key={name} className="rounded-2xl border bg-card p-5 shadow-card sm:p-7">
            <h2 className="text-xl font-semibold tracking-tight">{name}</h2>
            <p className="mt-1 text-pretty text-muted-foreground">{about}</p>
            {/* Ten short names fit into two columns. */}
            <ul className={`mt-3 ${guides.length > 5 ? "grid grid-cols-2 gap-x-4" : ""}`}>
              {guides.map(({ path, label }) => (
                <li key={path}>
                  <Link
                    href={path}
                    prefetch={false}
                    className="inline-flex min-h-11 items-center rounded-sm font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/60"
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <section className="mt-16">
        <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Connect your AI assistant</h2>
        <p className="mt-2 mb-6 max-w-[62ch] text-lg text-pretty text-muted-foreground">
          Choose your app. “Tested” means that we have signed in from the app, then made and checked links. For the others we follow the official
          instructions.
        </p>
        <AppPicker endpoint={endpoint} />
      </section>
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
