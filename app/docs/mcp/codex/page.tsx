import type { Metadata } from "next";
import { AppGuide, Code, endpoint, FilePlaces, KeyVariable, SignInNote } from "@/components/app-guide";
import { Section } from "@/components/text-page";
import { appInfo } from "@/lib/docs/apps";
import { codexCommand, codexConfig } from "@/lib/keys/connect";
import { pageMetadata, pages } from "@/lib/pages";

export const metadata: Metadata = pageMetadata(pages.codex);

export default function CodexPage() {
  return (
    <AppGuide
      page={pages.codex}
      app={appInfo("codex")}
      lead="Add TapTrail to Codex with two commands and a sign-in. The Codex command line, its editor extension and the ChatGPT desktop app share this setup."
      needs={["Codex, signed in with ChatGPT or an OpenAI key", "A terminal"]}
      prompt={[
        `Run: codex mcp add taptrail --url ${endpoint}`,
        "Then ask me to run: codex mcp login taptrail",
        "Then run: codex mcp list, and tell me if taptrail is in the list.",
      ]}
      check={
        <p>
          Run <code>codex mcp list</code>. TapTrail should be in the list. Inside Codex, <code>/mcp</code> shows it with its
          tools.
        </p>
      }
      errors={[
        ["TapTrail is listed, but asks for a sign-in", <>Run <code>codex mcp login taptrail</code>.</>],
        ["The browser does not open", <>Run <code>codex mcp login taptrail --no-browser</code>, and open the printed address yourself.</>],
        ["The key is not found", "Open a new terminal, so that Codex can see the saved key."],
      ]}
      remove={
        <>
          <p>The first command deletes the saved sign-in, the second removes TapTrail:</p>
          <Code text={"codex mcp logout taptrail\ncodex mcp remove taptrail"} label="Terminal" what="Copy commands" />
        </>
      }
    >
      <Section title="Connect with a sign-in">
        <p>You need no key. The commands are the same on Windows, Mac and Linux.</p>
        <Code text={codexCommand(endpoint)} label="Terminal" what="Copy commands" />
        <SignInNote />
      </Section>
      <Section title="Connect with an API key">
        <KeyVariable />
        <p>Add these lines at the end of the settings file of Codex. Keep everything that is already in it.</p>
        <Code text={codexConfig(endpoint)} label="config.toml" what="Copy lines" />
        <FilePlaces path=".codex/config.toml" />
      </Section>
    </AppGuide>
  );
}
