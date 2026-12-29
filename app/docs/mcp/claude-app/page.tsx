import type { Metadata } from "next";
import { AppGuide, Assistants, Code, endpoint, SignInNote } from "@/components/app-guide";
import { Section } from "@/components/text-page";
import { appInfo } from "@/lib/docs/apps";
import { pageMetadata, pages } from "@/lib/pages";

export const metadata: Metadata = pageMetadata(pages.claudeApp);

export default function ClaudeAppPage() {
  return (
    <AppGuide
      page={pages.claudeApp}
      app={appInfo("claude-app")}
      lead="Add TapTrail to the Claude app as a custom connector. The connector belongs to your Claude account, so it works on the web, on the desktop and on your phone."
      needs={[
        "A Claude account. The Free plan allows one custom connector.",
        "On Team and Enterprise plans, an owner must add the connector for everyone first. After that you only select Connect.",
      ]}
      selfService={false}
      prompt={[
        "I open claude.ai/customize/connectors.",
        "I select Add, then “Add custom connector”, paste the address and select Continue.",
        "I check the name, keep OAuth as the sign-in method, and select Add.",
        "I select Connect, sign in to TapTrail and allow access.",
      ]}
      check={
        <p>
          Open a new chat, select the plus button and then Connectors. TapTrail should be in the list and switched on.
        </p>
      }
      errors={[
        ["You already have a connector with this URL", "TapTrail is already there. Look for it among your connectors and select Connect."],
        ["You cannot add another connector", "The Free plan allows one. Remove the other one, or use another app."],
        ["There is no “Add custom connector”", "On Team and Enterprise plans, ask an owner of your organization."],
      ]}
      remove={
        <p>Open your connectors, select TapTrail, open the menu with three dots and select Remove.</p>
      }
    >
      <Section title="Connect with a sign-in">
        <ol>
          <li>
            Open <code>claude.ai/customize/connectors</code>.
          </li>
          <li>Select Add, then “Add custom connector”.</li>
          <li>Paste the address below and select Continue.</li>
          <li>Keep OAuth as the sign-in method, and select Add.</li>
          <li>Select Connect, sign in to TapTrail and allow access.</li>
        </ol>
        <Code text={endpoint} label="Server address" what="Copy address" />
        <SignInNote />
      </Section>
      <Section title="Connect with an API key">
        <p>
          Make a key under <Assistants />. Follow the same steps, but choose “API key” as the sign-in method, enter your key,
          and send it as “Authorization: Bearer”.
        </p>
      </Section>
    </AppGuide>
  );
}
