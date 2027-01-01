import { Heading, More, Part, wrap } from "@/components/landing/parts";
import { pages } from "@/lib/pages";
import { site } from "@/lib/site";

// Shown only when it works. The key is read when the site is built.
const checked = Boolean(process.env.SAFE_BROWSING_API_KEY);

const facts: [title: string, text: string, href: string, more: string][] = [
  ["No IP address is stored.", "TapTrail keeps the time, the region and the kind of device of a click, and no name.", pages.privacy.path, "What is stored"],
  ["No cookie from a normal short link.", "Opening one leaves nothing in the browser of your visitors.", pages.privacy.path, "Cookies and exceptions"],
  ["Fakes are stopped or questioned.", "Links to private networks are refused, and so are copies of well-known sites.", pages.terms.path, "How links are checked"],
  ...(checked ? [["New links are compared with Google’s list.", "Google Safe Browsing knows many dangerous sites, though not all of them.", pages.terms.path, "What the check can miss"] satisfies [string, string, string, string]] : []),
  ["Anyone can report a link.", "You need no account for it.", pages.report.path, pages.report.label],
  ["You can read the code.", "See for yourself how clicks are counted and what is saved.", site.repo, "TapTrail on GitHub"],
];

export const Safety = () => (
  <Part id="safety" ground="page">
    <div className={wrap}>
      <Heading id="safety" title="Careful with the people who click." />
      <dl className="mt-12 gap-x-20 sm:mt-16 lg:columns-2">
        {facts.map(([title, text, href, more]) => (
          <div key={title} className="break-inside-avoid border-t py-7">
            <dt className="text-2xl font-semibold tracking-tight text-balance">{title}</dt>
            <dd className="mt-2 max-w-[48ch] text-lg text-pretty text-muted-foreground">{text}</dd>
            <dd>
              <More href={href}>{more}</More>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  </Part>
);
