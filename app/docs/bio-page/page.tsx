import type { Metadata } from "next";
import { DocsPage } from "@/components/docs-page";
import { Section } from "@/components/text-page";
import { ABOUT_MAX, ITEMS_MAX } from "@/lib/bio/limits";
import { pageMetadata, pages } from "@/lib/pages";

export const metadata: Metadata = pageMetadata(pages.bio);

export default function BioPageGuide() {
  return (
    <DocsPage page={pages.bio}>
      <p className="mt-6">
        A bio page holds your links under one address, such as /@your-name. Put it in an Instagram profile, an email or a
        resume, and change the links whenever you like.
      </p>

      <Section title="Make your page">
        <ol>
          <li>Open “Bio page” in your dashboard and choose a name.</li>
          <li>Add a photo, your name and up to {ABOUT_MAX} characters about you. All three are optional.</li>
          <li>Press “Add a link” and choose one of your short links, or enter a new address. You can add up to {ITEMS_MAX}.</li>
          <li>Look at the preview, then press “Publish”.</li>
        </ol>
        <p>Until you publish it, only you can see the page. “Take offline” hides it again, and its address then says that the page is not here.</p>
      </Section>

      <Section title="Order, hide and remove links">
        <p>
          Drag a link by the dots on its left, or use the arrows below it. “Hide” keeps a link in your list but not on the
          page. “Remove” takes it off the page, and the short link itself goes on working.
        </p>
      </Section>

      <Section title="Choose a name">
        <p>
          A name has 3 to 30 letters, numbers and hyphens. Capitals make no difference. Names that look like one that is taken
          are refused, so nobody can pretend to be you with a zero in place of an “o”.
        </p>
        <p>
          You can change the name three times in 30 days. The old address then leads to the new one, and nobody else can ever
          take it.
        </p>
      </Section>

      <Section title="How clicks are counted">
        <p>
          A click on your page opens the short link and counts there once, with the source “Bio page”. Opening the page itself
          is not counted. Only you see the numbers, unless you turn on “Show them to visitors”. Visitors then see the clicks
          that came from the page, not those from anywhere else.
        </p>
      </Section>

      <Section title="Links with limits">
        <p>
          A link with a password still asks for it. Links that are off, expired or used up are left out of the page by
          themselves. This can take up to ten minutes when a link reaches its click limit, and until then the link says that it
          is used up.
        </p>
      </Section>

      <Section title="Who can see it">
        <p>
          Anyone with the address can open a published page. It never shows your email address. TapTrail asks search engines
          not to list bio pages. Everyone can report a page that breaks the rules.
        </p>
      </Section>
    </DocsPage>
  );
}
