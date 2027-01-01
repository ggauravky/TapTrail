import type { Metadata } from "next";
import Link from "next/link";
import { DocsPage } from "@/components/docs-page";
import { inlineLink, Section } from "@/components/text-page";
import { pageMetadata, pages } from "@/lib/pages";

export const metadata: Metadata = pageMetadata(pages.campaigns);

export default function CampaignsGuide() {
  return (
    <DocsPage page={pages.campaigns}>
      <p className="mt-6">
        A campaign holds the links that belong together, such as all links for a spring sale. You see their clicks as one number,
        and you can compare campaigns with each other.
      </p>

      <Section title="Make a campaign">
        <ol>
          <li>Open <Link href="/dashboard/campaigns" className={inlineLink}>Campaigns</Link> in your dashboard and give it a name.</li>
          <li>Open the campaign and add links you already have, or make new ones in it.</li>
        </ol>
        <p>You can also choose the campaign while you make or change a link, or for a whole CSV file.</p>
      </Section>

      <Section title="One campaign for each link">
        <p>
          A link is in one campaign at a time, so its clicks are never counted twice. To look at links in more than one way, use
          tags: a link can have up to 10.
        </p>
      </Section>

      <Section title="Read the numbers">
        <p>
          The page of a campaign shows clicks over 7, 30 or 90 days, and where they came from: countries, devices, browsers and
          sources. Below it you see which links bring the most.
        </p>
        <p>
          Clicks from before you added a link count too, because they belong to the link. Visitors are counted for each link and
          day, so a person who opens two links counts as two.
        </p>
      </Section>

      <Section title="Change or remove a campaign">
        <p>
          You can rename a campaign, move links out of it, or remove it. Removing a campaign only takes away the group. Its links
          and their clicks stay as they are.
        </p>
      </Section>
    </DocsPage>
  );
}
