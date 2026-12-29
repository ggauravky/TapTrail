import type { Metadata } from "next";
import { AppGuide, Assistants, Code, endpoint, SignInNote } from "@/components/app-guide";
import { Section } from "@/components/text-page";
import { appInfo } from "@/lib/docs/apps";
import { claudeSignInCommand, commandFor } from "@/lib/keys/connect";
import { pageMetadata, pages } from "@/lib/pages";

export const metadata: Metadata = pageMetadata(pages.claudeCode);

export default function ClaudeCodePage() {
  return (
    <AppGuide
      page={pages.claudeCode}
      app={appInfo("claude-code")}
      lead="Add TapTrail to Claude Code with two commands and a sign-in, or with one command and an API key. The commands are the same on Windows, Mac and Linux."
      needs={["Claude Code, installed and signed in", "A terminal"]}
      prompt={[
        `Run: claude mcp add --transport http --scope user taptrail ${endpoint}`,
        "Then ask me to run: claude mcp login taptrail",
        "Then run: claude mcp get taptrail, and tell me if it is connected.",
      ]}
      check={
        <p>
          Run <code>claude mcp get taptrail</code>. It should say “Connected”. Inside Claude Code, <code>/mcp</code> shows
          the same.
        </p>
      }
      errors={[
        ["taptrail already exists", <>Run <code>claude mcp remove --scope user taptrail</code>, then add it again.</>],
        ["Needs authentication", <>Run <code>claude mcp login taptrail</code>, or choose TapTrail under <code>/mcp</code>.</>],
        ["The browser does not open", <>Add <code>--no-browser</code> to the login command, and open the printed address yourself.</>],
        ["A sign-in is ignored", "A key that you added earlier comes first. Remove the server, then add it without the key."],
      ]}
      remove={
        <>
          <p>This also deletes the sign-in saved on your computer:</p>
          <Code text="claude mcp remove --scope user taptrail" label="Terminal" what="Copy command" />
        </>
      }
    >
      <Section title="Connect with a sign-in">
        <p>You need no key. The first command adds TapTrail, the second opens your browser.</p>
        <Code text={claudeSignInCommand(endpoint)} label="Terminal" what="Copy commands" />
        <SignInNote />
      </Section>
      <Section title="Connect with an API key">
        <ol>
          <li>
            Open <Assistants /> and make a key. Name it after the device it is for.
          </li>
          <li>Copy the command that TapTrail shows with the key, and run it. The key is shown only this once.</li>
        </ol>
        <p>If you saved only the key, put it into this command:</p>
        <Code text={commandFor(endpoint)} label="Terminal" what="Copy command" />
        <p>
          <code>--scope user</code> makes TapTrail work in all your projects, and keeps the key out of project files.
        </p>
      </Section>
    </AppGuide>
  );
}
