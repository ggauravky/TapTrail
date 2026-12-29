import type { Metadata } from "next";
import { AppGuide, Code, endpoint, FilePlaces, KeyVariable, Out, SignInNote } from "@/components/app-guide";
import { Section } from "@/components/text-page";
import { appInfo } from "@/lib/docs/apps";
import { cursorConfig, grokCommand } from "@/lib/keys/connect";
import { pageMetadata, pages } from "@/lib/pages";

export const metadata: Metadata = pageMetadata(pages.cursor);

export default function CursorPage() {
  return (
    <AppGuide
      page={pages.cursor}
      app={appInfo("cursor")}
      lead="Cursor is now called Grok Build, and its instructions have moved with it. TapTrail works in the editor through a settings file, and in the terminal through one command."
      needs={["Cursor or Grok Build, signed in"]}
      prompt={[
        `If the grok command exists, run: grok mcp add --transport http taptrail ${endpoint}`,
        `If it does not, add taptrail to mcpServers in ~/.cursor/mcp.json, with "url" set to the address.`,
        "Then tell me how to sign in, and check the connection with: grok mcp doctor taptrail",
      ]}
      check={
        <p>
          In the terminal, run <code>grok mcp doctor taptrail</code>. In the editor, open Customize in the sidebar. TapTrail
          should be there and switched on.
        </p>
      }
      errors={[
        ["TapTrail is there, but has no tools", <>Sign in first. In the terminal, type <code>/mcps</code> and press <code>i</code> on TapTrail.</>],
        ["The connection fails", "In the editor, open the Output panel and choose “MCP Logs”."],
        ["The key is not found", "Open a new terminal and start the app from there, or use the sign-in."],
        ["It works on your computer, but not in Cloud Agents", "Cloud Agents do not read your settings file. Add TapTrail in the web app too."],
      ]}
      remove={
        <>
          <p>
            In the editor, delete the <code>taptrail</code> part from the settings file. In the terminal:
          </p>
          <Code text="grok mcp remove taptrail" label="Terminal" what="Copy command" />
        </>
      }
    >
      <Section title="Connect in the terminal">
        <p>The command is the same on Windows, Mac and Linux. Your browser opens for the sign-in when TapTrail is first used.</p>
        <Code text={grokCommand(endpoint)} label="Terminal" what="Copy command" />
        <SignInNote />
      </Section>
      <Section title="Connect in the editor">
        <p>
          Add TapTrail to your personal settings file. If the file already has servers, add only the <code>taptrail</code>{" "}
          part beside them.
        </p>
        <Code text={cursorConfig(endpoint, false)} label="mcp.json" what="Copy settings" />
        <FilePlaces path=".cursor/mcp.json" />
        <p>
          The editor then asks you to sign in. See the{" "}
          <Out href="https://docs.grok.com/build/agents-window/mcp">official page for the editor</Out>.
        </p>
      </Section>
      <Section title="Connect with an API key">
        <KeyVariable />
        <p>Then use these settings. They hold only the name of the saved key, not the key itself.</p>
        <Code text={cursorConfig(endpoint, true)} label="mcp.json" what="Copy settings" />
      </Section>
    </AppGuide>
  );
}
