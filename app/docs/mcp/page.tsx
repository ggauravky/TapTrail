import type { Metadata } from "next";
import Link from "next/link";
import { Fragment } from "react";
import { Assistants, Code, endpoint, Status } from "@/components/app-guide";
import { DocsPage } from "@/components/docs-page";
import { inlineLink, Section, Table } from "@/components/text-page";
import { apps } from "@/lib/docs/apps";
import { CONNECTIONS_MAX, KEYS_MAX } from "@/lib/keys/limits";
import { pageMetadata, pages } from "@/lib/pages";

export const metadata: Metadata = pageMetadata(pages.mcp);

/** Breaks a long name only after an underscore, so it stays readable on a phone. */
const Tool = ({ name }: { name: string }) => (
  <code>
    {name.split("_").map((part, index) => (
      <Fragment key={part}>
        {index > 0 ? (
          <>
            _<wbr />
          </>
        ) : null}
        {part}
      </Fragment>
    ))}
  </code>
);

export default function McpPage() {
  return (
    <DocsPage page={pages.mcp}>
      <p className="mt-6">
        TapTrail has an MCP server, so your AI assistant can make and check short links in your account. You connect the
        assistant once. Then you ask in plain words, such as “shorten this, it’s my portfolio”.
      </p>

      <Section title="Choose your app">
        <p>
          “Tested” means that we have signed in from the app, then made and checked links. For the others we follow the official instructions.
        </p>
        <div className="mt-5 divide-y rounded-xl border">
          {apps.map(({ id, name, tested, key, limit }) => (
            <div key={id} className="flex flex-wrap items-center gap-x-4 px-4 py-3 sm:px-5">
              <Link href={`/docs/mcp/${id}`} prefetch={false} className={`${inlineLink} inline-flex min-h-11 items-center`}>
                {name}
              </Link>
              <div className="ml-auto">
                <Status tested={tested} />
              </div>
              <div className="w-full text-base text-muted-foreground">
                {key ? "Sign-in or API key" : "Sign-in only"}. {limit ? `${limit.replace(/\.$/, "")}.` : null}
              </div>
            </div>
          ))}
        </div>
        <p>
          Your app is not here? See{" "}
          <Link href={pages.otherApps.path} prefetch={false} className={inlineLink}>
            what an app must support
          </Link>
          . Not every AI app can connect.
        </p>
      </Section>

      <Section title="How connecting works">
        <p>Every app needs the address of the TapTrail server:</p>
        <Code text={endpoint} label="Server address" what="Copy address" />
        <ul>
          <li>With a sign-in, the app opens TapTrail in your browser and you allow access. You need no key.</li>
          <li>
            With an API key, you make a key under <Assistants /> and give it to the app. This suits apps in a terminal.
          </li>
        </ul>
        <p>
          On the sign-in page, read the name of the app, what it asks for and where it sends you. Allow it only if you
          started this yourself.
        </p>
      </Section>

      <Section title="What you can ask">
        <Table
          caption="Requests, the tool behind each one, and the result"
          head={["You ask", "Tool", "You get"]}
          rows={[
            ["Shorten this link", <Tool key="t" name="shorten_link" />, "A short link. Up to 10 addresses in one message."],
            ["Where is my menu link?", <Tool key="t" name="find_links" />, "Links whose name, address, tag or picture title fits"],
            ["Show my newest links", <Tool key="t" name="list_links" />, "10 links, or up to 25 at a time"],
            ["How many clicks this week?", <Tool key="t" name="get_link_stats" />, "Clicks for 7, 30 or 90 days, and for the days before"],
            ["Make a QR code for it", <Tool key="t" name="get_qr_code" />, "A black and white PNG, 1024 pixels wide"],
            ["Turn off the event link", <Tool key="t" name="turn_link_off" />, "The link stops for every visitor"],
            ["Turn it on again", <Tool key="t" name="turn_link_on" />, "The link opens again"],
          ]}
        />
        <p>
          The <Link href={pages.prompts.path} prefetch={false} className={inlineLink}>example prompts</Link> are ready to copy.
          Statistics here are totals per day. Places, devices and the sites your clicks come from are on the website. So are
          colours, logos and posters for QR codes.
        </p>
      </Section>

      <Section title="How a link gets its name">
        <ul>
          <li>Say “name it open-day”, and it gets exactly that name. If it is taken, you hear about it and get free names to choose from.</li>
          <li>Say what the link is, and the assistant suggests a short name. If that is taken, TapTrail picks a close free one.</li>
          <li>Say nothing or ask for random text, and it gets a random code.</li>
          <li>Shorten the same address twice, and you get the link you already have, unless you ask for a new one.</li>
        </ul>
        <p>Anyone can see a short link, so keep private details out of the name.</p>
      </Section>

      <Section title="Keep your key safe">
        <ul>
          <li>Anyone who has the key can use your links, so treat it like a password. Never put it in a public file.</li>
          <li>You can have {KEYS_MAX} active keys. Use one for each device, so you can revoke one without the others.</li>
          <li>A revoked key stops working at once. TapTrail stores only a scrambled version and cannot show it again.</li>
          <li>
            An assistant cannot delete a link, change where it leads, or read or change its password. It reaches only your
            own account.
          </li>
          <li>
            What the assistant reads goes to the company that runs it. The{" "}
            <Link href={pages.privacy.path} prefetch={false} className={inlineLink}>
              privacy page
            </Link>{" "}
            says what TapTrail keeps.
          </li>
        </ul>
      </Section>

      <Section title="Limits">
        <ul>
          <li>60 requests a minute for each key or connected app</li>
          <li>{CONNECTIONS_MAX} connected apps at a time</li>
          <li>100 new links a day through assistants, which also count towards the 200 a day of your account</li>
          <li>10 addresses in one message</li>
        </ul>
      </Section>

      <Section title="If something does not work">
        <Table
          caption="Problems and what to do"
          head={["You see", "What to do"]}
          rows={[
            ["The API key is wrong or was revoked", <>Make a new key under <Assistants />, then add the server again.</>],
            ["Your sign-in is not valid any more", "The app was disconnected, or its sign-in is too old. Connect it from the app again, and select “Allow” when TapTrail asks."],
            ["Add TapTrail to your app again", "The app still uses a connection from before our new sign-in. Remove TapTrail from the app and add it again."],
            ["A problem in one app", "Look at the end of the guide for that app."],
            ["Too many requests", "Wait a minute, then ask again."],
            ["The assistant does not use TapTrail", "Name it in your request: “shorten this with TapTrail”."],
            ["The name is taken", "Choose one of the free names in the answer, or another one."],
          ]}
        />
      </Section>
    </DocsPage>
  );
}
