import type { Metadata } from "next";
import { DocsPage } from "@/components/docs-page";
import { Section, Shot, Table } from "@/components/text-page";
import { PASS_SECONDS } from "@/lib/images/pass";
import { imagesOn } from "@/lib/images/limits";
import { PASSWORD_MIN } from "@/lib/links/options";
import { pageMetadata, pages } from "@/lib/pages";

export const metadata: Metadata = pageMetadata(pages.locks);

export default function LocksPage() {
  return (
    <DocsPage page={pages.locks}>
      <p className="mt-6">
        A TapTrail link can ask for a password, stop at a set time, or stop after a number of clicks. All three are free. You
        can set them when you make the link or add them later, and use them together.
      </p>

      <Section title="Which one to use">
        <Table
          caption="Three ways to limit a link"
          head={["Limit", "Use it when", "Visitors then see"]}
          rows={[
            ["Password", "Only some people should get in", "A page that asks for the password"],
            ["End date", "An offer or a sign-up closes", "“This link has expired”"],
            ["Click limit", "Only the first 50 people get something", "“This link is used up”"],
          ]}
        />
        <div className="mt-8 grid grid-cols-2 gap-4 sm:gap-8">
          <Shot src="/docs/password.webp" width={800} height={1200} alt="TapTrail page with the title “This link is locked”, a password field and a yellow button “Open link”">
            Before the password
          </Shot>
          <Shot src="/docs/used-up.webp" width={800} height={1200} alt="TapTrail page with the title “This link is used up” that says to ask the owner for a new link">
            After the last click
          </Shot>
        </div>
      </Section>

      <Section title="Password">
        <ul>
          <li>It needs at least {PASSWORD_MIN} characters. Send it another way than the link itself.</li>
          <li>TapTrail stores only a salted hash, so nobody can read it back, not even you. You can set a new one.</li>
          <li>After 10 wrong tries a visitor has to wait up to ten minutes.</li>
          <li>A click counts only after the right password.</li>
        </ul>
      </Section>

      <Section title="What a link password does not protect">
        <p>
          The password protects the short link, not the page behind it. Once someone is through, they see the real address in
          their browser and can pass it on. Anyone who knows that address gets in without your password.
        </p>
        <p>
          So for a private document, also limit who can open the document itself, for example in Google Drive. No password on
          a short link can replace that.
        </p>
        {imagesOn() ? (
          <p>
            Pictures you upload to TapTrail are different, because TapTrail shows them itself. With a password or a click
            limit, the picture’s own address stays closed too until the visitor passes the check. A cookie then opens it for{" "}
            {PASS_SECONDS / 60} minutes. As with any picture, someone who sees it can still save it.
          </p>
        ) : null}
      </Section>

      <Section title="End date">
        <p>
          You choose the day and the minute in your own time zone. From then on nobody gets through. If you change the date
          or remove it, the same link works again.
        </p>
      </Section>

      <Section title="Click limit">
        <ul>
          <li>
            The limit is exact. The database checks it and counts the click in one step, so a limit of 100 lets 100 through,
            even when many people arrive at once.
          </li>
          <li>It counts clicks, not people. Someone who opens the link twice uses two.</li>
          <li>Known bots and chat previews use up nothing, and they don’t learn where the link leads.</li>
          <li>If the link already had clicks when you set the limit, those count too.</li>
        </ul>
      </Section>
    </DocsPage>
  );
}
