import type { Metadata } from "next";
import Link from "next/link";
import { inlineLink, Section, TextPage } from "@/components/text-page";
import { pageMetadata, pages } from "@/lib/pages";
import { ADVISORY } from "@/lib/security/threats";
import { site } from "@/lib/site";

export const metadata: Metadata = pageMetadata(pages.terms);

// OWNER DECISIONS. This text only says what the app does. Not covered, because
// only the owner can decide it, if needed with legal advice:
//   1. Who runs TapTrail (a person's or company's name) and a private contact address.
//   2. The youngest age for an account.
//   3. Which country's law applies, and any limit of liability.
//   4. How people are told about changes to these terms.
export default function TermsPage() {
  return (
    <TextPage page={pages.terms}>
      <p className="mt-6">
        These terms apply when you make short links with TapTrail. TapTrail is free. What it stores is explained
        under <Link href="/privacy" className={inlineLink}>Privacy</Link>.
      </p>

      <Section title="Your account">
        <p>
          You sign in with a Google account or a passkey, so whoever can use one of these can use your links here. An AI assistant
          that you connect acts for you: you are responsible for the links it makes. You can disconnect it at any time on the
          Assistants page. The same is true for programs that use one of your API keys.
        </p>
        <p>
          The links of a team belong to the team. Its owners decide who is in it, and they can change, delete or keep the links that
          you made there, also after you leave. Invite only people who expect it.
        </p>
      </Section>

      <Section title="What you may not link to">
        <p>You are responsible for your links and the pages they lead to. Do not use TapTrail for:</p>
        <ul>
          <li>phishing, fraud, or pages that pretend to be another person or company</li>
          <li>viruses and other harmful software</li>
          <li>spam, or messages that people did not ask for</li>
          <li>content that is illegal</li>
          <li>hiding where a link leads in order to trick people</li>
        </ul>
        <p>Also, do not try to get around limits, blocks or security checks, and do not disturb the service for others.</p>
      </Section>

      <Section title="How links are checked">
        <p>
          When you make a link or change where it leads, TapTrail checks the address against its own list of blocked
          sites, looks for copies of well-known sites, and asks Google Safe Browsing.
        </p>
        <p>
          These checks are not perfect. They can miss a dangerous page or stop a safe one, and a page can change after the
          check. A TapTrail link is no promise that a page is safe. Google explains this in its{" "}
          <a href={ADVISORY} className={inlineLink}>Safe Browsing advisory</a>.
        </p>
      </Section>

      <Section title="Report a link">
        <p>
          If a TapTrail link is unsafe or breaks these terms, <Link href="/report" className={inlineLink}>report it</Link>.
          You need the short link and a reason. You don’t need an account, and TapTrail does not store who sent the report.
        </p>
      </Section>

      <Section title="What can happen to links and accounts">
        <p>
          Admins can turn off a link, block the site it leads to, or block an account or a team. A blocked account can only be
          deleted by its owner. Its links, API keys and connected apps stop working.
        </p>
        <p>
          If you think this was a mistake, open an issue on{" "}
          <a href={`${site.repo}/issues`} className={inlineLink}>GitHub</a>. Issues are public, so leave out personal
          information.
        </p>
      </Section>

      <Section title="What you can expect">
        <p>
          TapTrail is offered as it is. It can be slow, have errors, change or stop, so don’t use it for anything where a
          broken link would cause harm. Click counts are careful, but not exact.
        </p>
        <p>
          You can stop using TapTrail at any time. How to download your clicks and delete your account is explained
          under <Link href="/privacy" className={inlineLink}>Privacy</Link>.
        </p>
      </Section>
    </TextPage>
  );
}
