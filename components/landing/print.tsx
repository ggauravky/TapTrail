import { choice, Heading, More, Part, SampleCode, wrap } from "@/components/landing/parts";
import { QrShowcase } from "@/components/qr-showcase";
import { siteUrl } from "@/lib/app-url";
import { person } from "@/lib/landing/sample";
import { pages } from "@/lib/pages";
import { TEMPLATES, templates, type Content, type Template } from "@/lib/posters/content";
import { posterRatio } from "@/lib/posters/scene";
import { presets } from "@/lib/qr/design";
import { cornerSample, dotSample } from "@/lib/qr/draw";
import { cn } from "cn";

const styles = presets.slice(0, 4).map(({ name, design }) => ({ name, design, dots: dotSample(design.dots), corner: cornerSample(design.corners) }));

const colours = { main: "#17513b", accent: "#f2b705", paper: "#fffaf0", code: null };
const mira: [Template, Content][] = [
  ["poster", { ...colours, heading: "Open day at the kiln", text: `Saturday, 10 to 4\n${person.name}, ${person.work.toLowerCase().replace("pune", "Pune")}`, action: "Scan for the programme" }],
  ["table", { ...colours, heading: "Book a class", text: "Two hours at the wheel, for beginners.", action: "Scan to choose a day" }],
  ["card", { ...colours, heading: person.name, text: person.work, action: "Scan for my shop" }],
];
const shown = mira.map(([id, content]) => ({ id, content, name: templates[id].name, size: templates[id].size, ratio: posterRatio(id) }));

const kinds = new Intl.ListFormat("en").format(TEMPLATES.map((id, index) => (index === 0 || /^Instagram/.test(templates[id].name) ? templates[id].name : templates[id].name.toLowerCase())));
const facts = [
  "Your colours, shapes and logo",
  "PNG, SVG, or PDF in real print size",
  "Every code is read back before you download it",
  "Scans are counted apart from other clicks",
];

export const Print = () => (
  <Part id="print" ground="tint">
    <div className={wrap}>
      <Heading id="print" title="Ready for the wall, the table and the window." centred />
      <div className="mt-10 sm:mt-14">
        <QrShowcase styles={styles} templates={shown} target={siteUrl().origin} />
      </div>
      <div className="mt-14 grid items-center gap-10 border-t border-trail/25 pt-14 md:grid-cols-2 lg:gap-20">
        <div className="group/lead flex flex-col gap-6 sm:flex-row sm:items-center">
          <div role="img" aria-label="QR code that stays the same" className="w-36 shrink-0 rounded-xl bg-white p-4 shadow-card">
            <SampleCode className="text-landing-green" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xl font-semibold tracking-tight">Try it: the code stays the same.</h3>
            <p role="status" className="mt-1">
              It leads to{" "}
              <span className="hidden font-semibold group-has-[#lead-old:checked]/lead:inline">mirasen.example/2026</span>
              <span className="hidden font-semibold group-has-[#lead-new:checked]/lead:inline">mirasen.example/2027</span>
            </p>
            <fieldset className="mt-4 grid w-full max-w-72 grid-cols-2 gap-1 rounded-full bg-background/70 p-1">
              <legend className="sr-only">Where the code leads</legend>
              <label className={cn("relative", choice)}>
                <input type="radio" name="lead" id="lead-old" defaultChecked autoComplete="off" className="sr-only" />
                Old site
              </label>
              <label className={cn("relative", choice)}>
                <input type="radio" name="lead" id="lead-new" autoComplete="off" className="sr-only" />
                New site
              </label>
            </fieldset>
          </div>
        </div>
        <ul className="divide-y divide-trail/25">
          {facts.map((fact) => (
            <li key={fact} className="py-3 text-lg font-medium first:pt-0 last:pb-0">
              {fact}
            </li>
          ))}
        </ul>
      </div>
      <p className="mt-12 max-w-[60ch] text-pretty text-muted-foreground">There are designs for every place: {kinds}.</p>
      <div className="mt-2 flex flex-wrap gap-x-8">
        <More href={pages.scans.path}>{pages.scans.label}</More>
        <More href={pages.printed.path}>{pages.printed.label}</More>
      </div>
    </div>
  </Part>
);
