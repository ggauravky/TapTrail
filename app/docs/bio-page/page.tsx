import type { Metadata } from "next";
import { DocsPage } from "@/components/docs-page";
import { Section } from "@/components/text-page";
import { CARDS_MAX } from "@/lib/bio/design";
import { ABOUT_MAX, ITEMS_MAX } from "@/lib/bio/limits";
import { GALLERY_MAX, GALLERY_MIN } from "@/lib/bio/design";
import { templates } from "@/lib/bio/templates";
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
          <li>Open “Bio page” in your dashboard. A short guide asks for a name, a template and your first links.</li>
          <li>Add a photo, a cover picture and up to {ABOUT_MAX} characters about you. All of them are optional.</li>
          <li>Add cards until the page looks right. Your draft is saved while you work.</li>
          <li>Press “Publish”. Only then do visitors see your changes.</li>
        </ol>
        <p>Until you publish it, only you can see the page. “Take offline” hides it again, and its address then says that the page is not here.</p>
      </Section>

      <Section title="Cards">
        <p>
          A page holds up to {CARDS_MAX} cards with {ITEMS_MAX} different links. There are cards for links, featured links, social
          profiles, headings, texts and pictures, in three sizes. TapTrail knows many sites, such as Instagram, GitHub and
          YouTube, and puts a fitting icon on the card. You can choose another icon or upload your own logo.
        </p>
        <p>
          Cards snap into a grid, so they never lie on top of each other. Drag a card to move it. On a phone, press and hold
          first. With a keyboard, or if dragging is hard for you, use the buttons to move it up and down.
        </p>
        <p>“Hide” keeps a card for later without showing it. Removing a card never deletes the short link behind it.</p>
      </Section>

      <Section title="Galleries, dates and the highlight">
        <p>
          A gallery holds {GALLERY_MIN} to {GALLERY_MAX} pictures that visitors swipe through. Each picture can have its own
          title and link. You can choose several files at once.
        </p>
        <p>
          “Show only for a time” gives a card a start, an end or both, for a sale or an event. Outside that time visitors do
          not get the card, and it stays in your editor.
        </p>
        <p>
          “Highlight this card” puts a ring around one card. It pulses twice when the page opens, and stays still for people
          who turned motion off on their device.
        </p>
      </Section>
      <Section title="Pictures, cover and icons">
        <p>
          A picture card can open one of your links. Press “Add a link” on the card, and every press on the picture is counted
          like any other click. Write a title on the picture or below it, and choose half width, full width or edge to edge.
        </p>
        <p>
          Show the whole picture, or cut it square, wide or tall. When it is cut, press the part that has to stay in view. If a
          link is off or has expired, visitors still see its picture, only without the link.
        </p>
        <p>
          Under “Profile” you can add a cover, which stands above your photo or behind your name. Social profiles are small
          icons under your name. Choose “Card” as their place if you want one to be larger.
        </p>
      </Section>

      <Section title="Templates and design">
        <p>
          Choose one of {templates.length} templates and look at it before you apply it. A template changes the look and never your
          links, and “Undo” brings the old look back. After that, change colours, font, background, corners, spacing, shadows and
          buttons, for light and for dark. TapTrail warns you when a text is hard to read on its background. Some fonts look
          different on each device, because TapTrail uses the fonts that are already there.
        </p>
        <p>
          You can also put a picture behind the whole page and darken it until the text is easy to read. Under “Colours from a
          picture”, press one of your pictures to try colours that go with it.
        </p>
      </Section>

      <Section title="Work in two tabs, or without a connection">
        <p>
          If the connection is lost, the editor keeps your changes and saves them when it is back. If the page was changed in
          another tab or on another device, TapTrail asks which version to keep, and never overwrites one in silence.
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
