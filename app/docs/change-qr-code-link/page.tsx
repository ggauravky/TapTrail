import type { Metadata } from "next";
import Link from "next/link";
import { DocsPage } from "@/components/docs-page";
import { inlineLink, Section, Table } from "@/components/text-page";
import { pageMetadata, pages } from "@/lib/pages";

export const metadata: Metadata = pageMetadata(pages.printed);

export default function PrintedPage() {
  return (
    <DocsPage page={pages.printed}>
      <p className="mt-6">
        The printed pattern can never change. But if it holds a short link, you can change where that link leads, and every
        printed copy leads to the new page. If it holds the final address itself, nobody can change it.
      </p>

      <Section title="Check the code you already have">
        <p>Point your phone at it and read the address before you open it.</p>
        <ul>
          <li>
            <strong>A short address or the name of a QR service:</strong> the destination can probably be changed, but only in
            the account that made the code.
          </li>
          <li>
            <strong>The address of your own website:</strong> the code is fixed, but you can set up a redirect from that page
            on your website.
          </li>
          <li>
            <strong>Any other address:</strong> the code cannot be changed. You need a new one.
          </li>
        </ul>
        <p>TapTrail can only change codes that were made with TapTrail.</p>
      </Section>

      <Section title="Change a code made with TapTrail">
        <ol>
          <li>Open the link in your dashboard and choose “Edit”.</li>
          <li>Put the new address under “Leads to” and save.</li>
          <li>Scan a printed copy to check it.</li>
        </ol>
        <p>
          The next scan goes to the new address. Phones are told not to remember the old one. The clicks from before stay in
          your statistics.
        </p>
      </Section>

      <Section title="What you can change later">
        <Table
          caption="What can be changed after printing"
          head={["Part", "Can it change?"]}
          rows={[
            ["Where the link leads", "Yes, as often as you like"],
            ["Password, end date, click limit", "Yes, and you can remove them again"],
            ["Turning the link off and on", "Yes. The codes pause and work again after"],
            ["The short name", "No. It is what the code holds"],
            ["The tag of a saved design", "No, because printed copies hold it"],
            ["Colours and text on paper", "Only on new copies. Old ones keep working"],
          ]}
        />
      </Section>

      <Section title="Before you print many copies">
        <ul>
          <li>Choose the short name with care. It cannot be changed, and people can read it.</li>
          <li>Scan one printed copy with two different phones.</li>
          <li>Never delete the link while copies hang somewhere. To pause it, turn it off.</li>
          <li>
            Remember that a short link needs its service. If TapTrail or any other short link service is not reachable, its
            printed codes don’t work either. For a code that has to last for many years, an address on your own domain is
            safer.
          </li>
        </ul>
        <p>
          To count the scans of each printed copy, read{" "}
          <Link href={pages.scans.path} prefetch={false} className={inlineLink}>
            how to track QR code scans
          </Link>
          .
        </p>
      </Section>
    </DocsPage>
  );
}
