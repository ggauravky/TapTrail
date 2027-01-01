import type { Metadata } from "next";
import Link from "next/link";
import { Code } from "@/components/app-guide";
import { DocsPage } from "@/components/docs-page";
import { inlineLink, Section, Table } from "@/components/text-page";
import { ROWS_MAX } from "@/lib/imports/limits";
import { pageMetadata, pages } from "@/lib/pages";

export const metadata: Metadata = pageMetadata(pages.csv);

const prompt = `Turn my list into a CSV file in UTF-8 that I can upload to TapTrail.

First row: destination,name,tags,expires_at,click_limit

- destination: the full address, beginning with https://. Never guess an address. Leave out a row without one, and tell me which.
- name: the end of the short link, such as spring-sale. Leave it empty unless I gave one.
- tags: up to 10, with commas between them and quotes around all of them, such as "spring, poster".
- expires_at: such as 2027-12-31 18:00. Ask me if a date can be read in two ways.
- click_limit: a whole number, or empty.

At most ${ROWS_MAX} rows in a file. Make more files if there are more. At the end, tell me how many rows each file has.`;

export default function CsvGuide() {
  return (
    <DocsPage page={pages.csv}>
      <p className="mt-6">
        Put your addresses in a spreadsheet, save it as CSV, and TapTrail makes a short link for each row. You see every problem
        before anything is made.
      </p>

      <Section title="Upload a file">
        <ol>
          <li>Open <Link href="/dashboard/links/import" className={inlineLink}>Upload a CSV file</Link>, which is also a button on your Links page.</li>
          <li>Download the template, or use a file of your own, and choose it.</li>
          <li>Look at the preview. Rows with a problem say what is wrong.</li>
          <li>Start the upload, and download the result: your file with the short link of each row.</li>
        </ol>
      </Section>

      <Section title="Columns">
        <p>The first row names the columns. Their order does not matter, and other columns are ignored.</p>
        <Table
          caption="Columns of the file"
          head={["Column", "What it holds"]}
          rows={[
            [<code key="1">destination</code>, "The address the link leads to. The only column you need. “url” works as a name too."],
            [<code key="2">name</code>, "The name of the short link. Empty for a random one."],
            [<code key="3">tags</code>, "Up to 10 tags, with commas between them."],
            [<code key="4">expires_at</code>, "When the link stops, such as 2027-12-31 18:00."],
            [<code key="5">click_limit</code>, "The link stops after this many clicks."],
          ]}
        />
        <Code
          label="links.csv"
          what="Copy example"
          text={`destination,name,tags,expires_at,click_limit
https://example.com/spring,,"spring, poster",,
https://example.com/menu,,menu,2027-12-31 18:00,500`}
        />
        <p>There is no column for passwords, because files get copied and sent around. Set a password on the link itself.</p>
      </Section>

      <Section title="Let an AI assistant make the file">
        <p>Give an assistant your list, in any form, together with this prompt. Then upload the file it makes. The preview still checks every row.</p>
        <Code label="Prompt" what="Copy prompt" text={prompt} />
      </Section>

      <Section title="Dates and time zones">
        <p>
          Write the year first: <code>2027-12-31</code> or <code>2027-12-31 18:00</code>. A date such as 01/05/2027 is refused,
          because it means different days in different countries. Times count in the time zone of your computer, which the preview
          names.
        </p>
      </Section>

      <Section title="If something goes wrong">
        <ul>
          <li>Rows with a problem are left out and the others go on. Fix them in your file, and upload only those again.</li>
          <li>If you close the page or lose the connection, open the upload again and continue. No link is made twice.</li>
          <li>You can stop an upload. Links it made stay.</li>
          <li>Odd letters such as “Ã©” mean that the file has another encoding. Save it as “CSV UTF-8” and choose it again.</li>
        </ul>
      </Section>

      <Section title="Limits">
        <p>
          A file can have {ROWS_MAX} rows, and you can make {ROWS_MAX} links from files each day. What is left waits for the next
          day. All addresses go through the same safety checks as single links.
        </p>
      </Section>

      <Section title="Download your links">
        <p>
          “Export” under Analytics gives you a CSV file with the clicks of all your links, and a link or campaign has the same button. Texts that a spreadsheet could run as
          a formula are made harmless in every file from TapTrail.
        </p>
      </Section>
    </DocsPage>
  );
}
