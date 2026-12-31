import type { Metadata } from "next";
import { DocsPage } from "@/components/docs-page";
import { Section, Table } from "@/components/text-page";
import { FAILED_DAYS } from "@/lib/checks/result";
import { pageMetadata, pages } from "@/lib/pages";

export const metadata: Metadata = pageMetadata(pages.broken);

export default function BrokenLinkPage() {
  return (
    <DocsPage page={pages.broken}>
      <p className="mt-6">
        A short link on a poster can outlive the page behind it. TapTrail looks at those pages now and then and tells you in
        the dashboard when one seems to be gone.
      </p>

      <Section title="What you see">
        <ul>
          <li>The dashboard shows a notice with the number of broken links.</li>
          <li>In your list, such a link has the mark “Broken”. The filter “Broken” shows only these.</li>
          <li>The page of a link shows the last result and when it was checked.</li>
        </ul>
        <p>
          TapTrail never changes a link or turns it off because of a check, and it sends no email. To repair a link, edit it
          and enter the new address. The short link and its QR code stay the same.
        </p>
      </Section>

      <Section title="When a link counts as broken">
        <p>Only after failed checks on {FAILED_DAYS} different days, without a good answer in between.</p>
        <Table
          caption="What each answer means"
          head={["The site says", "Result", "Why"]}
          rows={[
            ["The page opens, also after redirects", "Works", "The count of failed days starts again"],
            ["404 or 410", "Failed", "The page does not exist"],
            ["500, 502, 504 or an error of its network", "Failed", "The site has a problem"],
            ["No such site name", "Failed", "The domain is gone"],
            ["403, 429, 503 or a wall against programs", "No clear answer", "The page may work well for people"],
            ["Nothing in time, or no connection", "No clear answer", "The site may only be slow, or closed to programs"],
          ]}
        />
      </Section>

      <Section title="How often TapTrail looks">
        <p>
          A small batch runs each night. It aims at one check a week for a link that works, and one the next night after a
          failed check. With very many links on TapTrail it can take longer. Links that are off, expired or used up are
          left out, and so are pictures you uploaded.
        </p>
        <p>“Check now” on the page of a link looks right away, up to 20 times in ten minutes. A day still counts only once.</p>
      </Section>

      <Section title="Turn checks off">
        <p>Open the link and press “Turn checks off”. You can do this for each link, and turn them on again at any time.</p>
      </Section>

      <Section title="What the check cannot see">
        <p>
          TapTrail reads only the first lines of an answer, never the page. So it does not notice a page that opens but
          says “sold out”, or a site that shows an error with the code for “all good”.
        </p>
      </Section>

      <Section title="For owners of websites">
        <p>
          The visitor “TapTrail-LinkCheck” in your logs is this check. It asks for the headers of one address, keeps no
          cookies and does not follow links on your pages. Each night it checks at most 20 links to one website, one after
          the other. If you refuse it, TapTrail shows “No clear answer” and never calls the link broken for that.
        </p>
      </Section>
    </DocsPage>
  );
}
