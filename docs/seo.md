# Search engines: pages, setup and monthly check

Every public page is one entry in [`lib/pages.ts`](../lib/pages.ts). From that list come:

- its title, description, canonical address and share texts
- its line in `/sitemap.xml`, with the date
- the "Last updated on" date on the page
- its link in the footer (guides for single AI apps are only in the docs)
- its share image, drawn from the title (only the home page has a picture of its own)

A test fails if a page is neither in the list nor closed to search engines, so a private page cannot slip in.

## Add a page for a feature

Only write about a feature once it is live and works. No "coming soon" pages: they help nobody, and search engines remember them.

1. **Is a page needed?** One page answers one question that people really search for. If a guide already answers it, add a section there instead.
2. **Add the entry** to `pages` in `lib/pages.ts`:

   ```ts
   short: {
     path: "/docs/words-people-search",
     kind: "guide",
     title: "The heading of the page",
     label: "Short name for links",
     description: "What the reader learns, in 50 to 160 characters.",
     changed: "2026-12-28",
   },
   ```

   Guides live under `/docs/`. That name is reserved, so it can never be a short link, and public pages skip the sign-in service to load faster.
3. **Write the page** in `app/docs/words-people-search/page.tsx`:

   ```tsx
   import type { Metadata } from "next";
   import { DocsPage } from "@/components/docs-page";
   import { Section } from "@/components/text-page";
   import { pageMetadata, pages } from "@/lib/pages";

   export const metadata: Metadata = pageMetadata(pages.short);

   export default function ShortPage() {
     return (
       <DocsPage page={pages.short}>
         <p className="mt-6">The answer, in the first two sentences.</p>
         <Section title="One step or question">
           <p>…</p>
         </Section>
       </DocsPage>
     );
   }
   ```

   `Table` and `Shot` in the same file draw tables and screenshots. Pictures go to `public/docs/` as WebP, with a text that says what they show.
   Put every `Section` directly inside `DocsPage`. The list "On this page" and the search are made from them.

   Then add the page to a topic in `lib/docs/topics.ts` (sidebar, docs home, previous and next) and to `app/docs/search-index/route.ts`. Tests fail if you forget one.
4. **Check every claim** against the code. Take limits from the code where you can, such as `PASSWORD_MIN`. Say what the feature does not do.
5. **Link to it** from the guide or home page section where a reader would want it.
6. **Run the checks:**

   ```
   npm run lint
   npm test
   npm run build
   ```

7. After it is live, open the address in Search Console under **URL inspection** and press **Request indexing**.

## Update a page

1. Change the text.
2. Set `changed` in `lib/pages.ts` to that day. The page and the sitemap both follow. Do this only when a reader would notice the difference, not for a typo or a new colour. Google stops trusting dates that move without a reason.
3. Never change the `path` of a page that is live. If it must change, add a permanent redirect from the old path in `next.config.ts`.

When a **feature** changes, look for it in `app/docs/`, `app/page.tsx`, `components/landing-*.tsx`, `README.md` and the privacy page. When a feature is removed, remove its text on the same day.

### The comparison with Bitly

Open every source in `app/docs/bitly-alternative/page.tsx`, compare each row, then set `CHECKED` there and `changed` in the list. Do this every three months. Change `CHECKED` only after really looking.

## Set up once

1. **Google.** In [Search Console](https://search.google.com/search-console), add `https://usetaptrail.vercel.app/` as a **URL prefix** property. Choose **HTML tag** and copy the code inside `content="…"` to `GOOGLE_SITE_VERIFICATION` in Vercel (Production).
2. **Bing.** In [Bing Webmaster Tools](https://www.bing.com/webmasters), import the site from Search Console, or add it with a meta tag and copy that code to `BING_SITE_VERIFICATION`.
3. Deploy again, because both codes are read during the build. Then press **Verify**.
4. Submit `https://usetaptrail.vercel.app/sitemap.xml` in both.

Moving to a domain of your own: [custom-domain.md](custom-domain.md), step 8.

## Every month

| Look at | Where | Do something when |
| --- | --- | --- |
| Pages in search | Search Console, **Pages** | A page from the sitemap is missing, or a short link or dashboard page appears |
| Searches and clicks | Search Console, **Performance** | A guide is shown often but rarely opened: improve its title and description |
| Average place | The same report, by page | A guide sits at place 8 to 20: make its answer clearer and more complete |
| Real speed | Search Console, **Core Web Vitals** | A page is not "Good". The report stays empty until enough people visit |
| Sitemap | Search Console, **Sitemaps** | It says anything but "Success" |
| Bing | Bing Webmaster Tools, **Search Performance** | The same as for Google |

Compare 28 days with the 28 days before. New pages often need weeks before the numbers mean anything.

## Guides for AI apps

Facts about each app are in `lib/docs/apps.ts`, and commands and settings are in `lib/keys/connect.ts`. The guide itself is `app/docs/mcp/<app>/page.tsx`.

- An app is "Tested" only if it is in `TESTED_APPS`. Add it there after it has made and checked a real link.
- The apps change often. Every few months, open each address in `source`, compare the steps, and set `APPS_CHECKED` to that day.
- Never write a settings format from memory.

## Blog posts

Each post is a line in `lib/blog/posts.ts` and a text in `content/blog/<slug>.mdx`. The page, sitemap, RSS feed, share image and structured data are made from these.

- **Draft:** `published: null`. Only `npm run dev` shows it. The live site answers 404. The text is still readable in the public repository once you push it.
- **Publish:** set `published` to the day, such as `"2027-01-05"`, and deploy. With the first post, "Blog" also appears in the header, footer and sitemap.
- **Change later:** set `changed` if readers would notice. Never change a `slug` after publishing.
- Start each part with `## Heading`, in plain text. "On this page" and the reading time come from the file.
- Write only what the code and tests show. Check every number again before publishing.
- To see drafts in a real build, set `BLOG_DRAFTS=1` for both `next build` and `next start`. The live site ignores it.
