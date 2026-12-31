import type { Metadata } from "next";
import Link from "next/link";
import { DocsPage } from "@/components/docs-page";
import { inlineLink, Section } from "@/components/text-page";
import { pageMetadata, pages } from "@/lib/pages";

export const metadata: Metadata = pageMetadata(pages.start);

const Guide = ({ page, children }: { page: { path: string }; children: React.ReactNode }) => (
  <Link href={page.path} prefetch={false} className={inlineLink}>
    {children}
  </Link>
);

export default function StartPage() {
  return (
    <DocsPage page={pages.start}>
      <p className="mt-6">
        A short link is a small address that leads to a long one. TapTrail makes it, draws a QR code for it and counts how
        often it is opened. All you need is a Google account.
      </p>

      <Section title="Make your first link">
        <ol>
          <li>
            <Guide page={{ path: "/sign-up" }}>Sign up</Guide> with Google. There is no password to choose.
          </li>
          <li>Press “New link” and paste the address it should lead to.</li>
          <li>Type a short name if you want one, such as “open-day”. Without one you get a random code of 7 characters.</li>
          <li>Create the link, copy it, and open it once yourself to see that it leads to the right page.</li>
        </ol>
        <p>Choose the name with care: it cannot be changed later. The address behind it can.</p>
      </Section>

      <Section title="Share it">
        <p>
          Send the link, or open its page and choose “QR code” for a code to print. If the page moves one day, edit the link.{" "}
          <Guide page={pages.printed}>Printed codes keep working</Guide>.
        </p>
      </Section>

      <Section title="See your clicks">
        <p>
          The page of a link shows its clicks by day, and which sites, devices and countries they came from. Visits by known
          bots are kept apart. <Guide page={pages.clicks}>How clicks are counted</Guide> explains what the numbers can and
          cannot tell you.
        </p>
      </Section>

      <Section title="Where to go next">
        <ul>
          <li>
            <Guide page={pages.locks}>Add a password, an end date or a click limit</Guide>
          </li>
          <li>
            <Guide page={pages.scans}>Find out which poster is scanned most</Guide>
          </li>
          <li>
            <Guide page={pages.passkeys}>Sign in with your fingerprint or face</Guide>
          </li>
          <li>
            <Guide page={pages.mcp}>Make links by asking an AI assistant</Guide>
          </li>
        </ul>
      </Section>
    </DocsPage>
  );
}
