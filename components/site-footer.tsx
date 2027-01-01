import { Wordmark } from "@/components/wordmark";
import { hasBlog } from "@/lib/blog/posts";
import { pages, pagesOf } from "@/lib/pages";
import { site } from "@/lib/site";

/** Only the main guides. All others are one step away, in the menu of every docs page. */
const guides = [pages.docs, pages.start, pages.bio, pages.teams, pages.api, pages.mcp];

const groups = [
  {
    name: "Product",
    links: [
      ["/", "Home"],
      ...(hasBlog() ? [[pages.blog.path, pages.blog.label]] : []),
      ["/sign-up", "Sign up"],
      ["/sign-in", "Sign in"],
      [site.repo, "GitHub"],
    ],
  },
  { name: "Docs", links: guides.map(({ path, label }) => [path, path === "/docs" ? "All docs" : label]) },
  {
    name: "About this site",
    links: [
      ...pagesOf("legal").map(({ path, label }) => [path, label]),
      [`${site.repo}/issues`, "Report a problem"],
    ],
  },
];

/** Below every public page, so each one leads to the others. */
export const SiteFooter = () => (
  <footer className="overflow-hidden border-t">
    <div className="mx-auto w-full max-w-7xl px-4 pt-14 sm:px-6 sm:pt-20 lg:px-8">
      <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div>
          <Wordmark />
          <p className="mt-2 text-muted-foreground">Short links with honest click counts</p>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3">
          {groups.map(({ name, links }) => (
            <div key={name}>
              <h2 className="font-medium">{name}</h2>
              <ul aria-label={name} className="mt-2">
                {links.map(([href, label]) => (
                  <li key={href}>
                    <a
                      href={href}
                      className="inline-flex min-h-11 items-center rounded-sm text-muted-foreground transition-colors duration-150 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/60 sm:min-h-10"
                    >
                      {label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <p
        aria-hidden="true"
        className="mt-14 -mb-[0.28em] bg-linear-to-b from-foreground/14 to-foreground/2 bg-clip-text text-center text-[min(24vw,19rem)] leading-none font-semibold tracking-[-0.06em] text-transparent select-none sm:mt-20"
      >
        TapTrail
      </p>
    </div>
  </footer>
);
