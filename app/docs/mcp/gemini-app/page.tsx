import type { Metadata } from "next";
import { AppGuide, Code, endpoint, SignInNote } from "@/components/app-guide";
import { Section } from "@/components/text-page";
import { appInfo } from "@/lib/docs/apps";
import { pageMetadata, pages } from "@/lib/pages";

export const metadata: Metadata = pageMetadata(pages.geminiApp);

export default function GeminiAppPage() {
  return (
    <AppGuide
      page={pages.geminiApp}
      app={appInfo("gemini-app")}
      lead="Add TapTrail to the Gemini app as a custom app. You do this once on the web, and it then works in the phone app too. Google offers custom apps only to some accounts."
      needs={[
        "A personal Google Account. Work and school accounts cannot add custom apps.",
        "To be 18 or older and in the US, with Gemini in English. These are Google’s rules.",
        "The History setting of Gemini switched on",
      ]}
      selfService={false}
      prompt={[
        "I open gemini.google.com on a computer, then Settings, then Connected Apps. If it is missing, I look under Personal Intelligence first.",
        "Under “Custom apps” I paste the address and select Next.",
        "I sign in to TapTrail and allow access.",
        "I type @ in a new chat and choose TapTrail.",
      ]}
      check={
        <p>
          Type <code>@</code> in a chat. TapTrail should be in the list. Choose it.
        </p>
      }
      errors={[
        ["There is no “Custom apps”", "Check the points under “What you need”. Google does not offer it to every account."],
        ["There is no “Connected Apps”", "Open Personal Intelligence in the settings first."],
        ["It asks for a client ID", "Leave it empty. TapTrail registers the app by itself."],
        ["It cannot be added on a phone", "Add it on the web. After that it also works on your phone."],
      ]}
      remove={
        <p>
          On gemini.google.com open Settings, then Connected Apps. Under “Custom apps”, turn TapTrail off.
        </p>
      }
    >
      <Section title="Connect with a sign-in">
        <ol>
          <li>
            On a computer, open <code>gemini.google.com</code>. At the bottom select Settings, then Connected Apps.
          </li>
          <li>Under “Custom apps”, paste the address below. If you already have a custom app, select “Add a custom app” first.</li>
          <li>Select Next, sign in to TapTrail and allow access.</li>
          <li>
            Type <code>@</code> in a chat and choose TapTrail.
          </li>
        </ol>
        <Code text={endpoint} label="Server address" what="Copy address" />
        <SignInNote />
        <p>Google’s own page mentions no way to enter an API key here.</p>
      </Section>
    </AppGuide>
  );
}
