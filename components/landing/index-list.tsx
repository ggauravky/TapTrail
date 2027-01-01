import Link from "next/link";
import { Heading, More, Part, wrap } from "@/components/landing/parts";
import { imagesOn } from "@/lib/images/limits";
import { ROWS_MAX } from "@/lib/imports/limits";
import { pages, type PublicPage } from "@/lib/pages";
import { TEMPLATES } from "@/lib/posters/content";
import { site } from "@/lib/site";

type Entry = [name: string, text: string, to: PublicPage | string];

/** Every feature a visitor can use, with its guide. Cut words here, never features. */
export const everything: [group: string, entries: Entry[]][] = [
  ["Make", [
    ["Short links", "A long address becomes a short one", pages.start],
    ["Names", "Choose the word after the slash", pages.start],
    ...(imagesOn() ? [["Image links", "A short link that shows your picture", pages.privacy] satisfies Entry] : []),
    ["CSV upload", `Up to ${ROWS_MAX} links from one file`, pages.csv],
    ["AI assistants", "Ask for a link in your own words", pages.mcp],
  ]],
  ["Share", [
    ["QR codes", "In your colours, with your logo", pages.scans],
    ["Posters", `${TEMPLATES.length} designs, ready to print`, pages.scans],
    ["Bio page", "All your links on one page", pages.bio],
    ["Tagged copies", "One copy for each place you share", pages.scans],
  ]],
  ["Control", [
    ["Passwords", "Asked before the link opens", pages.locks],
    ["End dates", "The link stops by itself", pages.locks],
    ["Click limits", "It stops after the last one", pages.locks],
    ["Turning off", "And on again, at any time", pages.locks],
    ["Changing the address", "Also after printing", pages.printed],
    ["Broken link check", "Marks links that no longer open", pages.broken],
  ]],
  ["Measure", [
    ["Clicks", "Without known bots", pages.clicks],
    ["Unique visitors", "Counted for each day", pages.clicks],
    ["Places", "Countries and regions", pages.clicks],
    ["Devices", "Kind, browser and system", pages.clicks],
    ["Sources", "The site a click came from", pages.clicks],
    ["QR scans", "Apart from other clicks", pages.scans],
    ["CSV export", "Every click in a file", pages.csv],
  ]],
  ["Work together", [
    ["Campaigns", "Links that belong together", pages.campaigns],
    ["Teams", "Owners, editors and viewers", pages.teams],
    ["Tags and search", "Find a link again", pages.start],
  ]],
  ["Build", [
    ["API", "Make and read links from code", pages.api],
    ["MCP", "A server for AI apps", pages.mcp],
    ["OpenAPI file", "For your tools", "/api/v1/openapi.json"],
    ["Source code", "On GitHub", site.repo],
  ]],
  ["Your account", [
    ["Google or passkey", "No new password to remember", pages.passkeys],
    ["Light and dark", "The switch is at the top", "#top"],
  ]],
];

const name = "font-semibold underline decoration-border decoration-2 underline-offset-4 outline-none rounded-sm hover:decoration-trail focus-visible:ring-3 focus-visible:ring-ring/60";

export const IndexList = () => (
  <Part id="everything" ground="white">
    <div className={wrap}>
      <Heading id="everything" title="Everything TapTrail does." />
      <div className="mt-10 gap-x-12 sm:mt-14 sm:columns-2 lg:columns-3">
        {everything.map(([group, entries]) => (
          <div key={group} className="mb-10 break-inside-avoid">
            <h3 className="border-b pb-2 text-xl font-semibold tracking-tight">{group}</h3>
            <ul>
              {entries.map(([title, text, to]) => (
                <li key={title} className="relative py-2.5">
                  {typeof to === "string" ? (
                    <a href={to} className={`${name} after:absolute after:inset-0`}>{title}</a>
                  ) : (
                    <Link href={to.path as never} prefetch={false} className={`${name} after:absolute after:inset-0`}>{title}</Link>
                  )}
                  <span className="block text-muted-foreground">{text}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="text-lg">
        Coming from Bitly? <More href={pages.bitly.path}>See both side by side</More>
      </p>
    </div>
  </Part>
);
