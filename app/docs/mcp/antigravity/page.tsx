import type { Metadata } from "next";
import { AppGuide, Assistants, Code, endpoint, FilePlaces, SignInNote } from "@/components/app-guide";
import { Section } from "@/components/text-page";
import { appInfo } from "@/lib/docs/apps";
import { antigravityCommand, antigravityConfig } from "@/lib/keys/connect";
import { pageMetadata, pages } from "@/lib/pages";

export const metadata: Metadata = pageMetadata(pages.antigravity);

export default function AntigravityPage() {
  return (
    <AppGuide
      page={pages.antigravity}
      app={appInfo("antigravity")}
      lead="Add TapTrail in the Antigravity app with a sign-in, or in the Antigravity CLI with one command and an API key. The app, the CLI and the IDE read the same settings file."
      needs={["The Antigravity app, CLI or IDE"]}
      prompt={[
        `Run: agy mcp add --type http taptrail ${endpoint}`,
        "Then tell me to type /mcp, choose taptrail, and select Authenticate.",
        "Then run: agy mcp list, and tell me if taptrail is in the list.",
      ]}
      check={
        <p>
          Run <code>agy mcp list</code>, or type <code>/mcp</code> in the CLI. In the app, look under Plugins, Installed, MCP
          Servers.
        </p>
      }
      errors={[
        ["There is no “MCP Servers” in the app", "The Knowledge Work layout hides it. Open Settings, General, Interface Layout, and choose Software Engineering."],
        ["Auth Needed", <>Type <code>/mcp</code> in the CLI, choose TapTrail, and select Authenticate.</>],
        ["The server is ignored after you edited the file", <>Use <code>serverUrl</code> for the address. Antigravity does not read <code>httpUrl</code>.</>],
      ]}
      remove={
        <>
          <p>In the app, open the menu beside TapTrail under MCP Servers and select Delete. In the terminal:</p>
          <Code text="agy mcp remove taptrail" label="Terminal" what="Copy command" />
        </>
      }
    >
      <Section title="Connect in the app with a sign-in">
        <ol>
          <li>Open Plugins, then Installed, and scroll to MCP Servers.</li>
          <li>Select Add MCP Server (+), then “+ Custom”.</li>
          <li>Paste the address below as Server URL, and select Continue.</li>
          <li>Name it taptrail and select Add. Then select Authenticate and sign in to TapTrail.</li>
        </ol>
        <Code text={endpoint} label="Server address" what="Copy address" />
        <SignInNote />
      </Section>
      <Section title="Connect in the CLI with an API key">
        <p>
          Make a key under <Assistants />, and put it into this command. It is the same on Windows, Mac and Linux.
        </p>
        <Code text={antigravityCommand(endpoint)} label="Terminal" what="Copy command" />
      </Section>
      <Section title="Connect by editing the file">
        <p>
          The IDE has no form for this, so add TapTrail to the settings file. If the file already has servers, add only the{" "}
          <code>taptrail</code> part beside them.
        </p>
        <Code text={antigravityConfig(endpoint)} label="mcp_config.json" what="Copy settings" />
        <FilePlaces path=".gemini/config/mcp_config.json" />
        <p>This file holds your key as plain text, so never share it or put it into a project.</p>
      </Section>
    </AppGuide>
  );
}
