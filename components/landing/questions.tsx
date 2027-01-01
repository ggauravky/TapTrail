import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { Heading, Part, wrap } from "@/components/landing/parts";
import { IMAGES_PER_USER, imagesOn } from "@/lib/images/limits";
import { GUIDE_APPS, TESTED_APPS } from "@/lib/keys/connect";
import { pages } from "@/lib/pages";
import { site } from "@/lib/site";

const link = "rounded-sm font-medium text-trail underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/60";
const To = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <Link href={href as never} prefetch={false} className={link}>
    {children}
  </Link>
);
const list = (names: readonly string[]) => new Intl.ListFormat("en", { type: "conjunction" }).format(names);

const questions: [string, React.ReactNode][] = [
  ["What does it cost?", "Nothing. TapTrail is free, and there is no paid plan."],
  ["Can I change where a link goes after printing?", <>Yes. Give the link a new address, and every printed code follows. Here is <To key="p" href={pages.printed.path}>how to change a printed code</To>.</>],
  ["Can I change a link’s name?", "No, because printed copies carry it. Make a new link with the name you want. The old one keeps working."],
  ["Do visitors need an account?", "No. They open your link like any other address."],
  ["Can I use it for my shop or school?", <>Yes, as long as your links follow the <To key="t" href={pages.terms.path}>terms of use</To>. With a <To key="m" href={pages.teams.path}>team</To>, several people can look after the same links.</>],
  ["Do I need an AI assistant?", "No. Everything works on the website, and some things only there, such as the QR studio, posters, passwords and end dates."],
  [
    "Which assistants work with TapTrail?",
    <>
      TapTrail uses the open standard MCP, so an app can work if it lets you add a remote server. There are guides for{" "}
      {list(GUIDE_APPS)}. {TESTED_APPS.length > 0 ? `We have tested ${list(TESTED_APPS)} ourselves. ` : null}Read{" "}
      <To href={pages.mcp.path}>how to connect an assistant</To>.
    </>,
  ],
  [
    "What does the company behind my assistant see?",
    "What you write, and what TapTrail answers: the names, addresses, tags and click counts of the links you ask about. TapTrail itself does not keep your messages.",
  ],
  ...(imagesOn()
    ? [["Can a short link show a picture?", `Yes. Upload a picture, and the short link shows it. An account can hold ${IMAGES_PER_USER} pictures.`] satisfies [string, string]]
    : []),
  [
    "What do you save about people who click?",
    <>
      The time, country, region, kind of device, browser, system, and the site or copy they came from. No IP address and no
      name. The only cookie is a 5-minute pass for pictures behind a password or click limit. The{" "}
      <To href={pages.privacy.path}>privacy page</To> has every detail.
    </>,
  ],
  [
    "Can I check how it counts?",
    <>
      Yes. The code is public <a href={site.repo} className={link}>on GitHub</a>, and you can run your own copy.
    </>,
  ],
];

export const Questions = () => (
  <Part id="questions" ground="page">
    <div className={wrap}>
      <Heading id="questions" title="Questions" centred />
      <div className="mx-auto mt-10 max-w-3xl divide-y border-y sm:mt-14">
        {questions.map(([question, answer]) => (
          <details key={question} name="questions" className="group">
            <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 rounded-sm py-3 text-lg font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/60 [&::-webkit-details-marker]:hidden">
              <span>{question}</span>
              <ChevronDown aria-hidden="true" className="size-5 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180" />
            </summary>
            <div className="max-w-[64ch] pb-6 text-pretty text-muted-foreground">{answer}</div>
          </details>
        ))}
      </div>
    </div>
  </Part>
);
