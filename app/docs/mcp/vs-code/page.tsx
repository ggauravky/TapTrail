import type { Metadata } from "next";
import { AppGuide, Code, endpoint, FilePlaces, KeyVariable, Out, SignInNote } from "@/components/app-guide";
import { Section } from "@/components/text-page";
import { appInfo } from "@/lib/docs/apps";
import { copilotConfig } from "@/lib/keys/connect";
import { pageMetadata, pages } from "@/lib/pages";

export const metadata: Metadata = pageMetadata(pages.vscode);

export default function VsCodePage() {
  return (
    <AppGuide
      page={pages.vscode}
      app={appInfo("vs-code")}
      lead="Add TapTrail to GitHub Copilot in VS Code. The same setup also works in the Copilot command line on that computer."
      needs={[
        "A current version of VS Code",
        "GitHub Copilot, signed in. In an organization, your admin may limit MCP servers.",
      ]}
      prompt={[
        "Open ~/.copilot/mcp-config.json. Create it if it does not exist.",
        `Add "taptrail" to "mcpServers", with "type" "http", "url" set to the address, and "tools" ["*"].`,
        "Then tell me to run “Chat: Open Customizations”, open MCP Servers and sign in to TapTrail.",
      ]}
      check={
        <p>
          Run “Chat: Open Customizations” from the Command Palette and open MCP Servers. TapTrail should be in the list.
        </p>
      }
      errors={[
        ["“Copilot Global” is missing", "Choose Copilot as the session target in the chat, then try again."],
        ["TapTrail asks for a sign-in", "Select Authenticate in the server actions of the session."],
        [
          "A setting with ${input:…} is refused",
          <>Copilot does not support it. Use the sign-in, or {"${TAPTRAIL_KEY}"} as shown above.</>,
        ],
        ["The key is not found", <>Open a new terminal and start VS Code from there with <code>code</code>, or use the sign-in.</>],
      ]}
      remove={
        <p>
          Run “Chat: Open Customizations”, open MCP Servers, and open the menu (…) beside TapTrail. Select Uninstall.
        </p>
      }
    >
      <Section title="Connect with a sign-in">
        <ol>
          <li>
            Open the Command Palette with <code>Ctrl+Shift+P</code>, or <code>Cmd+Shift+P</code> on a Mac.
          </li>
          <li>Run “Chat: Open Customizations” and select MCP Servers.</li>
          <li>Select Add Server (+) in the User group, then HTTP.</li>
          <li>Paste the address below, and enter taptrail as the server ID.</li>
          <li>Select Global, then Copilot Global. Sign in to TapTrail when VS Code asks.</li>
        </ol>
        <Code text={endpoint} label="Server address" what="Copy address" />
        <SignInNote />
      </Section>
      <Section title="Connect with an API key">
        <KeyVariable />
        <p>
          Then add TapTrail to the settings file. If the file already has servers, add only the <code>taptrail</code> part
          beside them. It holds only the name of the saved key, not the key itself.
        </p>
        <Code text={copilotConfig(endpoint, true)} label="mcp-config.json" what="Copy settings" />
        <FilePlaces path=".copilot/mcp-config.json" />
        <p>
          The older file <code>.vscode/mcp.json</code> has another format. See the{" "}
          <Out href="https://code.visualstudio.com/docs/agents/reference/mcp-configuration">official reference</Out>.
        </p>
      </Section>
    </AppGuide>
  );
}
