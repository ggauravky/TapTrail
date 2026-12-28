import { Wordmark } from "@/components/wordmark";
import { pagesOf } from "@/lib/pages";
import { site } from "@/lib/site";

const groups = [
  { name: "Guides", links: pagesOf("guide").map(({ path, label }) => [path, label]) },
  {
    name: "About this site",
    links: [
      ...pagesOf("legal").map(({ path, label }) => [path, label]),
      [`${site.repo}/issues`, "Report a problem"],
      [site.repo, "GitHub"],
    ],
  },
];

/** Below every public page, so each one leads to the others. */
export const SiteFooter = () => (
  <footer className="border-t bg-card">
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-x-10 gap-y-4 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center gap-x-4">
        <Wordmark />
        <p className="pt-[0.2em] text-muted-foreground">Short links with honest click counts</p>
      </div>
      <nav aria-label="Footer" className="space-y-3">
        {groups.map(({ name, links }) => (
          <ul key={name} aria-label={name} className="flex flex-wrap gap-x-6">
            {links.map(([href, label]) => (
              <li key={href}>
                <a
                  href={href}
                  className="inline-flex min-h-11 items-center rounded-sm text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/60"
                >
                  {label}
                </a>
              </li>
            ))}
          </ul>
        ))}
      </nav>
    </div>
  </footer>
);
