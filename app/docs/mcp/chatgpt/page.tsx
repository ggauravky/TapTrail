import type { Metadata } from "next";
import { AppGuide, Code, endpoint, Out, SignInNote } from "@/components/app-guide";
import { Section } from "@/components/text-page";
import { appInfo } from "@/lib/docs/apps";
import { pageMetadata, pages } from "@/lib/pages";

export const metadata: Metadata = pageMetadata(pages.chatgpt);

export default function ChatGptPage() {
  return (
    <AppGuide
      page={pages.chatgpt}
      app={appInfo("chatgpt")}
      lead="Add TapTrail to ChatGPT on the web as a custom MCP server. ChatGPT turns it into a plugin that you choose in a chat."
      needs={[
        "ChatGPT in a browser. Custom servers do not work in the phone app.",
        <>
          A plan that allows it. OpenAI’s{" "}
          <Out href="https://help.openai.com/en/articles/12584461">help page</Out> names Business, Enterprise and Edu. In a
          workspace, your admin can also switch it off.
        </>,
      ]}
      selfService={false}
      prompt={[
        "I open chatgpt.com/plugins, select the plus button, then “Add custom MCP server”.",
        "I enter the name and the address, and choose OAuth.",
        "I read the warning, accept it if I agree, and select “Create as a plugin”.",
        "I install the plugin, sign in to TapTrail and allow access.",
        "I type @ in a new chat and choose TapTrail.",
      ]}
      check={
        <p>
          Type <code>@</code> in a chat and choose TapTrail.
        </p>
      }
      errors={[
        ["There is no “Add custom MCP server”", "Your plan or your workspace does not allow it. Ask the admin of your workspace."],
        ["TapTrail is not in the @ list", "Install the plugin first. You find it among your personal plugins."],
        ["It asks before each change", "This is on purpose. Check what it will do, then allow it."],
      ]}
      remove={
        <p>
          Open <code>chatgpt.com/plugins</code> and remove TapTrail there. OpenAI’s instructions do not describe this step, so
          the names of the buttons may differ.
        </p>
      }
    >
      <Section title="Connect with a sign-in">
        <ol>
          <li>
            Open <code>chatgpt.com/plugins</code>, select the plus button, then “Add custom MCP server”.
          </li>
          <li>Enter TapTrail as the name, and the address below as Server URL.</li>
          <li>Choose OAuth for the authentication.</li>
          <li>Read the warning. If you agree, select “I understand and want to continue”, then “Create as a plugin”.</li>
          <li>Install the plugin, sign in to TapTrail and allow access.</li>
        </ol>
        <Code text={endpoint} label="Server address" what="Copy address" />
        <SignInNote />
        <p>An API key does not work here, because ChatGPT has no field for one.</p>
      </Section>
    </AppGuide>
  );
}
