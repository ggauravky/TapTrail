import type { Metadata } from "next";
import Link from "next/link";
import { Fragment } from "react";
import { Command } from "@/components/command";
import { inlineLink, Section, Table, TextPage } from "@/components/text-page";
import { siteUrl } from "@/lib/app-url";
import { CLAUDE_APP_TESTED, commandFor } from "@/lib/keys/connect";
import { CONNECTIONS_MAX, KEYS_MAX } from "@/lib/keys/limits";
import { pageMetadata, pages } from "@/lib/pages";

export const metadata: Metadata = pageMetadata(pages.mcp);

const endpoint = new URL("/api/mcp", siteUrl()).href;
const assistants = (
  <Link href="/dashboard/assistants" prefetch={false} className={inlineLink}>
    Assistants
  </Link>
);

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
    <TextPage page={pages.mcp}>
      <p className="mt-6">
        TapTrail has an MCP server, so an AI assistant can make and check short links in your account. You add it to Claude
        Code with one command and an API key. Then you ask in plain words, such as “shorten this, it’s my portfolio”.
      </p>

      <Section title="Connect Claude Code">
        <ol>
          <li>Sign in to TapTrail, open {assistants}, and make a key. Name it after the device it is for.</li>
          <li>Copy the command that TapTrail shows with the key, and run it in your terminal. The key is shown only this once.</li>
          <li>
            Start Claude Code and type <code>/mcp</code>. TapTrail should be listed as connected.
          </li>
        </ol>
        <p>If you saved only the key, put it into this command:</p>
        <div className="mt-4">
          <Command text={commandFor(endpoint)} label="Terminal" what="Copy command" />
        </div>
      </Section>

      {CLAUDE_APP_TESTED ? (
        <Section title="Connect the Claude app">
          <ol>
            <li>Make a key under {assistants} and copy it.</li>
            <li>In Connectors, add a custom connector with the address below.</li>
            <li>For the sign-in choose “API key”, enter your key, and send it as “Authorization: Bearer”.</li>
          </ol>
        </Section>
      ) : null}

      <Section title="Other apps">
        <p>
          {CLAUDE_APP_TESTED ? "We have tested Claude Code and the Claude app." : "So far we have tested only Claude Code."} Another
          app can work if it connects to remote MCP servers over Streamable HTTP and either lets people sign in (OAuth) or lets
          you set a header.
        </p>
        <div className="mt-4">
          <Command text={endpoint} label="Server address" what="Copy address" />
        </div>
        <h3>With a sign-in</h3>
        <ol>
          <li>Add a remote MCP server in the app, with the server address above. You need no key.</li>
          <li>The app opens a sign-in page. Sign in to TapTrail there.</li>
          <li>
            Read the name of the app, what it asks for and where it will send you. Allow it only if you started this
            yourself and know the app.
          </li>
        </ol>
        <p>
          To stop an app, open {assistants} and select Disconnect. It loses access at once and stays off until you allow it
          there again.
        </p>
        <h3>With a key</h3>
        <p>Make a key under {assistants}, and send it in this header:</p>
        <div className="mt-4">
          <Command text="Authorization: Bearer YOUR_KEY" label="Header" what="Copy header" />
        </div>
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
            ["The API key is wrong or was revoked", <>Make a new key under {assistants}, then add the server again.</>],
            ["The user disconnected this app", <>Open {assistants} and select “Allow again” beside the app.</>],
            ["taptrail already exists", <>Run <code>claude mcp remove --scope user taptrail</code>, then the command with the new key.</>],
            ["Too many requests", "Wait a minute, then ask again."],
            ["The assistant does not use TapTrail", "Name it in your request: “shorten this with TapTrail”."],
            ["The name is taken", "Choose one of the free names in the answer, or another one."],
          ]}
        />
      </Section>
    </TextPage>
  );
}
