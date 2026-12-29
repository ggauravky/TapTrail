import type { Metadata } from "next";
import { Assistants, Code, endpoint, SignInNote } from "@/components/app-guide";
import { DocsPage } from "@/components/docs-page";
import { Section, Table } from "@/components/text-page";
import { setupPrompt } from "@/lib/docs/setup-prompt";
import { pageMetadata, pages } from "@/lib/pages";

export const metadata: Metadata = pageMetadata(pages.otherApps);

export default function OtherAppsPage() {
  return (
    <DocsPage page={pages.otherApps}>
      <p className="mt-6">
        An app that is not on our list can work with TapTrail if it meets two conditions. We have not tested other apps, so
        try yours with a link that does not matter.
      </p>

      <Section title="What the app must support">
        <ul>
          <li>Remote MCP servers over Streamable HTTP</li>
          <li>A sign-in with OAuth, or a field for a request header</li>
        </ul>
        <p>For the sign-in, TapTrail lets apps register by themselves. You need no client ID and no secret.</p>
      </Section>

      <Section title="Why some apps cannot connect">
        <Table
          caption="Reasons an app cannot connect"
          head={["The app", "Why it does not work"]}
          rows={[
            ["Starts only local servers", "TapTrail runs on the internet, not as a program on your computer."],
            ["Supports only the older SSE type", "TapTrail answers only over Streamable HTTP."],
            ["Has no sign-in and no header field", "TapTrail must know whose links to use."],
            ["Has no MCP support", "There is nothing to connect to. Use the website instead."],
          ]}
        />
      </Section>

      <Section title="Connect with a sign-in">
        <ol>
          <li>Add a remote MCP server in the app. Some apps call it a custom connector, custom app or plugin.</li>
          <li>Enter the address below. If the app asks for a type, choose HTTP or Streamable HTTP.</li>
          <li>Sign in to TapTrail when your browser opens, and allow access.</li>
        </ol>
        <Code text={endpoint} label="Server address" what="Copy address" />
        <SignInNote />
      </Section>

      <Section title="Connect with an API key">
        <p>
          Make a key under <Assistants />, and send it in this header:
        </p>
        <Code text="Authorization: Bearer YOUR_KEY" label="Header" what="Copy header" />
        <p>Settings files differ from app to app, so take their format from the instructions of your app.</p>
      </Section>

      <Section title="Setup prompt">
        <p>If the app can change files or run commands, it can set itself up:</p>
        <Code
          text={setupPrompt({
            app: "this app",
            endpoint,
            source: "look them up for this app before you start",
            steps: [
              "Check that this app supports remote MCP servers over Streamable HTTP. If it does not, stop and tell me.",
              "Add the server in the way the official instructions describe.",
              "Tell me how to sign in, and check the connection.",
            ],
          })}
          label="Prompt"
          what="Copy prompt"
        />
        <p>Never paste a real key into a chat.</p>
      </Section>

      <Section title="Check that it works">
        <p>
          Ask “List my newest TapTrail links”. This changes nothing. A new account has no links yet, and the answer should say
          so.
        </p>
      </Section>

      <Section title="If something does not work">
        <Table
          caption="Problems and what to do"
          head={["You see", "What to do"]}
          rows={[
            ["The API key is wrong or was revoked", "Make a new key, and check that “Bearer” and a space stand before it."],
            ["Not found, or the wrong type of server", "Enter the whole address, with /api/mcp at the end."],
            ["The sign-in page shows an error", "Close it and start again from the app, not from the page."],
          ]}
        />
      </Section>

      <Section title="Disconnect">
        <p>
          Remove the server in the app. Then open <Assistants /> and select Disconnect beside the app, or Revoke beside its
          key. Its access ends at once. Links it made keep working.
        </p>
      </Section>
    </DocsPage>
  );
}
