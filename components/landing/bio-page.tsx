import Link from "next/link";
import { BioLooks } from "@/components/landing/bio-looks";
import { Heading, More, Part, wrap } from "@/components/landing/parts";
import { buttonVariants } from "@/components/ui/button";
import { bioBody, BIO_STYLE, themeClass, themeCss, type BioView, type ViewCard } from "@/lib/bio/view";
import { findTemplate } from "@/lib/bio/templates";
import { appHost } from "@/lib/links/short-url";
import { person } from "@/lib/landing/sample";
import { pages } from "@/lib/pages";

const picture = (image: string, caption = ""): ViewCard => ({
  kind: "image", size: "wide", title: "", text: caption, icon: null, image: `/landing/${image}.svg`, code: null, locked: false, clicks: null,
  look: { x: 50, y: 50, shape: "square", words: caption ? "over" : "none", ratio: 1 },
});
const card = (card: Partial<ViewCard> & Pick<ViewCard, "kind" | "title">): ViewCard => ({ size: "wide", text: "", icon: null, image: null, code: null, locked: false, clicks: null, ...card });

const looks = ["gallery", "festival", "night", "notebook", "terminal", "billboard"].flatMap((id) => findTemplate(id) ?? []);

/** The same shape as a real page, drawn by the same code. Nothing in it is a link, because nobody owns the page. */
const view: BioView = {
  name: person.page,
  title: person.name,
  about: "AI/ML and full stack developer from Lucknow. I build intelligent apps and modern web products.",
  photo: "/landing/gaurav.svg",
  cover: null,
  backdrop: null,
  theme: looks[0].theme,
  cards: [
    card({ kind: "social", title: "GitHub", icon: "github", top: true }),
    card({ kind: "social", title: "X", icon: "x", top: true }),
    card({ kind: "featured", title: "See my projects", text: "Apps, AI and experiments", image: "/landing/project.svg" }),
    { ...card({ kind: "gallery", title: "" }), pictures: [picture("chat", "Chat app"), picture("certificate", "TrueCert"), picture("photos", "Instax")] },
    card({ kind: "link", title: "Read my blog", icon: "book", size: "small" }),
    card({ kind: "link", title: "Book a call", icon: "calendar", size: "small" }),
  ],
};
// It is a picture inside another page, so its heading is no heading and its footer stays out.
const html = bioBody(view, true).split("<footer>")[0].replace(/<(\/?)h1\b/g, "<$1h3");
const css = `${BIO_STYLE.replaceAll(".bio h1", ".bio h3")}${looks.map(({ id, theme }) => themeCss(theme, `.bio.look-${id}`)).join("")}`;

export const BioPage = () => (
  <Part id="page" ground="green">
    <style dangerouslySetInnerHTML={{ __html: css }} />
    <div className={wrap}>
      <Heading id="page" title="All your links, on a page that looks like you." centred soft="text-landing-green-soft" />
      <BioLooks looks={looks.map(({ id, name, theme }) => ({ id, name, className: `${themeClass(theme)} look-${id}` }))} html={html} address={`${appHost()}/@${person.page}`} />
      <div className="mt-12 flex flex-col items-center text-center">
        <p className="max-w-[58ch] text-lg text-pretty text-landing-green-soft">
          Add links, pictures, galleries, text and profiles. Show a card only between two dates. Nobody sees a change before you press Publish.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
          <Link href="/dashboard/bio" prefetch={false} className={buttonVariants({ size: "lg", className: "bg-white px-7 text-landing-green hover:bg-white/90" })}>
            Make your page
          </Link>
          <More href={pages.bio.path} className="focus-visible:ring-white">How bio pages work</More>
        </div>
      </div>
    </div>
  </Part>
);
