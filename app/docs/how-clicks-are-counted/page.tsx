import type { Metadata } from "next";
import Link from "next/link";
import { DocsPage } from "@/components/docs-page";
import { inlineLink, Section, Shot, Table } from "@/components/text-page";
import { pageMetadata, pages } from "@/lib/pages";
import { site } from "@/lib/site";

export const metadata: Metadata = pageMetadata(pages.clicks);

export default function ClicksPage() {
  return (
    <DocsPage page={pages.clicks}>
      <p className="mt-6">
        If a link shows more clicks than you have readers, machines probably opened it too. Chat apps open a link to draw a
        preview, search engines follow it, and mail filters test it. Tools differ in how many of these they leave out. Here
        is what TapTrail does, and where it can be wrong.
      </p>

      <Section title="What counts as a click">
        <p>
          A click is one visit that TapTrail sent on to your address. If the same person opens the link twice, that is two
          clicks. With a password or a click limit, it counts when they get through. Your own visits count too.
        </p>
        <p>
          Counting happens on the server before the page loads. Ad blockers and private windows don’t change it.
        </p>
      </Section>

      <Section title="What is left out">
        <Table
          caption="Visits that are not counted as clicks"
          head={["Visit", "How TapTrail knows"]}
          rows={[
            ["Chat and social previews", "Apps such as WhatsApp, Slack, Telegram and Facebook name themselves"],
            ["Search engines and other bots", "They are on a public list of known bots, or send no name at all"],
            ["Pages loaded ahead of time", "The browser says that nobody has opened the page yet"],
            ["Checks without content", "They ask only if the link works (a HEAD request)"],
            ["Floods from one network", "Over 500 clicks at once on one link, then more than one a second"],
          ]}
        />
        <p>
          These visitors still get an answer. In a flood people still reach your page, and the chart says how many clicks
          were left out.
        </p>
      </Section>

      <Section title="Clicks and unique visitors">
        <Shot
          className="mt-5"
          src="/docs/link-page.webp"
          width={1156}
          height={951}
          alt="Page of a link in TapTrail with 657 clicks, 405 unique visitors, a chart by day, and lists of countries, devices and sites"
        >
          The page of one link, with sample clicks
        </Shot>
        <p>
          A daily unique visitor is one browser on one network, for one link, on one day. Days run from midnight to midnight
          UTC. TapTrail makes a code from the IP address and the browser name to recognise a second visit. The code changes
          every day, and the IP address is never stored.
        </p>
        <p>
          That is why someone who comes back tomorrow counts again. We don’t add the days up and call the sum “people”,
          because it isn’t.
        </p>
      </Section>

      <Section title="Where the numbers are only approximate">
        <ul>
          <li>Two people with the same phone model on one Wi-Fi can look like one visitor.</li>
          <li>One person who switches from Wi-Fi to mobile data looks like two.</li>
          <li>A bot that pretends to be a normal browser counts as a click. So can a mail filter.</li>
          <li>
            Once a day a check marks clicks that came in a row at almost equal pauses. They stay in the count, marked as
            possibly automated.
          </li>
          <li>Country and region come from the network. A VPN or a mobile network can show another place.</li>
          <li>iPads often say that they are a Mac, and in-app browsers can look like Safari or Chrome.</li>
        </ul>
      </Section>

      <Section title="Why another tool shows a different number">
        <p>
          Website statistics usually count one step later: the page has to load and run a script, and some visitors block
          it. So a short link often shows more visits than the page it leads to. Social networks may count a tap that never
          reached the link.
        </p>
        <p>Compare one tool with itself over time. That says more than comparing two tools with each other.</p>
        <p>
          You can check our rules yourself:{" "}
          <a href={`${site.repo}/blob/main/lib/clicks/classify.ts`} className={inlineLink}>
            the code that sorts visits
          </a>{" "}
          is public. What is saved with a click is on the{" "}
          <Link href={pages.privacy.path} prefetch={false} className={inlineLink}>
            privacy page
          </Link>
          .
        </p>
      </Section>
    </DocsPage>
  );
}
