import { DocsDrawer, DocsSidebar } from "@/components/docs-nav";
import { DocsSearch, SearchBox } from "@/components/docs-search";
import { LandingHeader } from "@/components/landing-header";
import { SiteFooter } from "@/components/site-footer";
import { topics } from "@/lib/docs/topics";
import { pages } from "@/lib/pages";

const groups = [
  { name: "", links: [{ href: pages.docs.path, label: "Docs home" }] },
  ...topics.map((topic) => ({
    name: topic.name,
    links: topic.pages.map(({ path, label }) => ({ href: path, label })),
  })),
];

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <LandingHeader />
      <div className="mx-auto w-full max-w-7xl flex-1 px-4 sm:px-6 lg:grid lg:grid-cols-[14.5rem_minmax(0,1fr)] lg:gap-x-12 lg:px-8">
        <div className="flex gap-2 pt-3 pb-5 lg:hidden">
          <DocsDrawer groups={groups} />
          <SearchBox />
        </div>
        <aside className="hidden lg:block">
          <div className="sticky top-20 flex max-h-[calc(100dvh-5rem)] flex-col pt-4">
            <SearchBox />
            <div className="relative -mx-1 mt-5 [scrollbar-width:thin] overflow-y-auto overscroll-contain px-1 pb-10">
              <DocsSidebar groups={groups} />
            </div>
          </div>
        </aside>
        <div className="min-w-0 lg:pt-3">{children}</div>
      </div>
      <SiteFooter />
      <DocsSearch />
    </>
  );
}
