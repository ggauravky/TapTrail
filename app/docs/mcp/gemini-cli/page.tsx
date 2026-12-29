import type { Metadata } from "next";
import { AppGuide, Assistants, Code, endpoint, FilePlaces, Out, SignInNote } from "@/components/app-guide";
import { inlineLink, Section } from "@/components/text-page";
import Link from "next/link";
import { appInfo } from "@/lib/docs/apps";
import { geminiCliCommand, PLACEHOLDER } from "@/lib/keys/connect";
import { pageMetadata, pages } from "@/lib/pages";

export const metadata: Metadata = pageMetadata(pages.geminiCli);

export default function GeminiCliPage() {
  return (
    <AppGuide
      page={pages.geminiCli}
      app={appInfo("gemini-cli")}
      lead={
        <>
          Gemini CLI can use TapTrail, but Google closed it for personal accounts on June 18, 2026. With a free, AI Pro or AI
          Ultra account, use{" "}
          <Link href={pages.antigravity.path} prefetch={false} className={inlineLink}>
            Antigravity
          </Link>{" "}
          instead.
        </>
      }
      needs={[
        <>
          One of the accounts that Google{" "}
          <Out href="https://github.com/google-gemini/gemini-cli#readme">still allows</Out>: a Gemini Code Assist Standard or
          Enterprise licence, Code Assist for GitHub, or a paid API key
        </>,
        "A terminal",
      ]}
      prompt={[
        `Run: gemini mcp add --scope user --transport http taptrail ${endpoint}`,
        "Then tell me to type: /mcp auth taptrail",
        "Then run: gemini mcp list, and tell me if taptrail is in the list.",
      ]}
      check={
        <p>
          Run <code>gemini mcp list</code>, or type <code>/mcp</code> in Gemini CLI. TapTrail should be connected.
        </p>
      }
      errors={[
        ["You cannot sign in to Gemini CLI", "Your account is probably one that Google moved to Antigravity."],
        ["Disconnected", <>Gemini CLI may not trust the current folder. Run <code>gemini trust</code> there, if you trust it yourself.</>],
        ["TapTrail asks for a sign-in", <>Type <code>/mcp auth taptrail</code>.</>],
      ]}
      remove={<Code text="gemini mcp remove --scope user taptrail" label="Terminal" what="Copy command" />}
    >
      <Section title="Connect with a sign-in">
        <p>
          Run this command. Then start Gemini CLI, type <code>/mcp auth taptrail</code> and sign in.
        </p>
        <Code text={geminiCliCommand(endpoint)} label="Terminal" what="Copy command" />
        <SignInNote />
      </Section>
      <Section title="Connect with an API key">
        <p>
          Make a key under <Assistants />, and put it into this command. It is the same on Windows, Mac and Linux.
        </p>
        <Code text={geminiCliCommand(endpoint, PLACEHOLDER)} label="Terminal" what="Copy command" />
        <p>
          <code>--scope user</code> saves it in your personal settings file, not in a project:
        </p>
        <FilePlaces path=".gemini/settings.json" />
      </Section>
    </AppGuide>
  );
}
