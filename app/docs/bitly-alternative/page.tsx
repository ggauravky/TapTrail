import type { Metadata } from "next";
import { DocsPage } from "@/components/docs-page";
import { inlineLink, Section, Table } from "@/components/text-page";
import { pageMetadata, pages, readableDate } from "@/lib/pages";

export const metadata: Metadata = pageMetadata(pages.bitly);

/** The day every statement about Bitly was last compared with the sources below. */
const CHECKED = "2026-12-28";
const sources = [
  ["Bitly: Pricing", "https://bitly.com/pages/pricing/"],
  ["Bitly help: Why are there ads on my links?", "https://support.bitly.com/hc/en-us/articles/32874287800333"],
  ["Bitly help: How do I set an expiration date?", "https://support.bitly.com/hc/en-us/articles/43445764258957"],
  ["Bitly help: How does Bitly handle traffic from bots?", "https://support.bitly.com/hc/en-us/articles/360028512711"],
];

export default function BitlyPage() {
  return (
    <DocsPage page={pages.bitly}>
      <p className="mt-6">
        For a few links a day with full statistics, TapTrail gives you more for free. For your own domain, a team, or an
        agreement about uptime, choose Bitly. We make TapTrail, so check the sources below yourself.
      </p>

      <Section title="The free plans side by side">
        <Table
          caption="Free plans of TapTrail and Bitly"
          head={["", "TapTrail", "Bitly Free"]}
          rows={[
            ["Price", "Free, no paid plan", "Free, paid plans from $10 a month, billed yearly"],
            ["New links", "Up to 200 a day", "5 a month"],
            ["QR codes", "One for every link, plus poster designs", "2 a month"],
            ["Names you choose", "For every link", "3 a month"],
            ["Ads", "None", "A preview page with an ad before the destination"],
            ["Change where a link leads", "Yes", "Paid plans"],
            ["End date", "Yes", "Some paid plans"],
            ["Click limit and password", "Yes", "Not on the pricing page"],
            ["Your logo in a QR code", "Yes", "Paid plans"],
            ["Clicks on a link", "No limit", "No limit"],
          ]}
        />
        <p>
          Checked on <time dateTime={CHECKED}>{readableDate(CHECKED)}</time>. Prices are in US dollars.
        </p>
      </Section>

      <Section title="Where Bitly is better">
        <ul>
          <li>
            <strong>Your own domain.</strong> Bitly includes one from its Core plan. TapTrail links always use TapTrail’s
            address.
          </li>
          <li>
            <strong>Teams and companies.</strong> Bitly’s Enterprise plan has several users with permissions, single sign-on
            and a promise of 99.99% uptime. TapTrail is a small project with one person per account and no such promise.
          </li>
          <li>
            <strong>Connections.</strong> Bitly has an API and works with tools such as Canva, HubSpot and Shopify. TapTrail
            has neither.
          </li>
          <li>
            <strong>Large amounts.</strong> Bitly makes links and codes from a CSV or Excel file on its larger plans.
            TapTrail makes them one by one.
          </li>
          <li>
            <strong>City statistics.</strong> Bitly shows cities on its Premium plan. TapTrail stops at the region, on
            purpose.
          </li>
          <li>
            <strong>More than links.</strong> Bitly also offers landing pages, on the free plan too.
          </li>
        </ul>
      </Section>

      <Section title="Where TapTrail is better">
        <ul>
          <li>Visitors go straight to your page, without an ad in between.</li>
          <li>You can fix or change a link after sharing it, without paying.</li>
          <li>
            Your statistics have no time limit, and you can download every click as a CSV file. Bitly’s plans list 30 days
            of data on Core and up to one year on Premium.
          </li>
          <li>Device, browser and region are included. Bitly lists data by city and device type on Premium.</li>
          <li>Posters, table stands and stickers around the QR code come ready to print.</li>
        </ul>
      </Section>

      <Section title="About the same">
        <p>
          Both leave out known bots, and both say that some still get through. With both, a printed code depends on the
          service: if you leave, links do not move with you.
        </p>
      </Section>

      <Section title="Sources">
        <ul>
          {sources.map(([name, href]) => (
            <li key={href}>
              <a href={href} rel="nofollow" className={inlineLink}>
                {name}
              </a>
            </li>
          ))}
        </ul>
        <p>Bitly is a trademark of its owner. TapTrail has no connection with Bitly.</p>
        <p>Something changed or wrong here? Use “Report a problem” at the bottom of the page.</p>
      </Section>
    </DocsPage>
  );
}
