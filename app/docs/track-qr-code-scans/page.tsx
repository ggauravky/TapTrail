import type { Metadata } from "next";
import Link from "next/link";
import { posterRatio } from "@/lib/posters/scene";
import { LazyArt } from "@/components/lazy-art";
import { DocsPage } from "@/components/docs-page";
import { inlineLink, Section, Table } from "@/components/text-page";
import { siteUrl } from "@/lib/app-url";
import { pageMetadata, pages } from "@/lib/pages";
import { templates, TEMPLATES, type Template } from "@/lib/posters/content";

export const metadata: Metadata = pageMetadata(pages.scans);

const uses: Record<Template, string> = {
  poster: "Walls and notice boards",
  post: "Social media, to share",
  story: "Social media, full screen",
  table: "Menus and counters",
  card: "Handing out to people",
  flyer: "Letterboxes and bags",
  stickers: "Packaging and windows",
};
const samples: Template[] = ["poster", "table"];

export default function ScansPage() {
  return (
    <DocsPage page={pages.scans}>
      <p className="mt-6">
        A QR code cannot count anything itself. It is only a picture of an address. To count scans, the code has to hold a
        short link: the link counts the visit and sends the person on. TapTrail makes both, and it is free.
      </p>

      <Section title="Set it up">
        <ol>
          <li>Make a short link to your page.</li>
          <li>Open the link and choose “QR code”. Take only the code, or put it on a ready-made poster.</li>
          <li>Give the design a name that says where it will hang, such as “Library”.</li>
          <li>Download it, print it, and scan the printed copy once with your own phone.</li>
          <li>Look at the link’s page. “Scans per design” shows how often each one was scanned.</li>
        </ol>
      </Section>

      <Section title="See which poster works">
        <p>
          Save one design for each place. Every saved design gets a tag of its own, so all of them lead to the same page but
          are counted apart. The code for “Library” holds an address like this:
        </p>
        <p className="overflow-x-auto rounded-lg border bg-card px-4 py-3 font-semibold">
          {siteUrl().host}/open-day?via=qr-library
        </p>
        <p>
          Copying one file and hanging it in five places does not work for this. All five would hold the same address, and
          nobody could tell their scans apart.
        </p>
        <div className="mt-6 grid grid-cols-2 items-end gap-4 sm:gap-8">
          {samples.map((template) => (
            <figure key={template}>
              <LazyArt
                target={siteUrl().origin}
                ratio={posterRatio(template)}
                art={{
                  kind: "poster",
                  template,
                  content: templates[template].sample,
                  label: `Sample: ${templates[template].name}`,
                }}
              />
              <figcaption className="mt-2 text-base text-muted-foreground">
                Sample: {templates[template].name.toLowerCase()}
              </figcaption>
            </figure>
          ))}
        </div>
      </Section>

      <Section title="Which size to choose">
        <Table
          caption="Templates and their sizes"
          head={["Template", "Size", "Good for"]}
          rows={TEMPLATES.map((template) => [templates[template].name, templates[template].size, uses[template]])}
        />
        <p>
          Printed templates come as a PDF in their real size. If a print shop asks for bleed, you can add 3 mm on every side.
        </p>
        <p>
          Never print the code itself smaller than 2 cm. Codes with a long name or a logo need more, and TapTrail shows the
          smallest width for yours. For posters people often use a tenth of the distance: 20 cm for someone who stands 2
          metres away. That is a rule of thumb, not something we measured.
        </p>
        <p>
          Before you can download a code, TapTrail reads it back in two sizes. If your colours or logo make it unreadable,
          you find out before you print.
        </p>
      </Section>

      <Section title="Examples">
        <ul>
          <li>
            <strong>An event:</strong> one poster design for each building. Afterwards, let the same link lead to the photos.
          </li>
          <li>
            <strong>A café:</strong> a table stand that leads to the menu. When prices change, change the link, not the stands.
          </li>
          <li>
            <strong>A shop:</strong> one design for the window and one for the business card, to see which one people use.
          </li>
        </ul>
      </Section>

      <Section title="What the numbers can’t tell you">
        <ul>
          <li>Scans are not people. Someone who scans twice counts as two scans.</li>
          <li>You see the time, country, region, device and browser, but not who it was.</li>
          <li>The region is often wrong on mobile networks. The tag of the design is the better sign of the place.</li>
          <li>Someone who points a camera at the code but does not open the link is not counted.</li>
        </ul>
        <p>
          More about this: <Link href={pages.clicks.path} prefetch={false} className={inlineLink}>how clicks are counted</Link>.
        </p>
      </Section>
    </DocsPage>
  );
}
