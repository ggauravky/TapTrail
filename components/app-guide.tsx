import Link from "next/link";
import type { ReactNode } from "react";
import { Command } from "@/components/command";
import { DocsPage } from "@/components/docs-page";
import { inlineLink, Section, Table } from "@/components/text-page";
import { siteUrl } from "@/lib/app-url";
import { APPS_CHECKED, type AppInfo } from "@/lib/docs/apps";
import { setupPrompt } from "@/lib/docs/setup-prompt";
import { KEY_VARIABLE, PLACEHOLDER } from "@/lib/keys/connect";
import { readableDate, type PublicPage } from "@/lib/pages";

export const endpoint = new URL("/api/mcp", siteUrl()).href;

export const Assistants = () => (
  <Link href="/dashboard/assistants" prefetch={false} className={inlineLink}>
    Assistants
  </Link>
);

export const Out = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} className={inlineLink}>
    {children}
  </a>
);

export const Status = ({ tested }: { tested: boolean }) => (
  <span
    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[0.9375rem] font-medium whitespace-nowrap ${tested ? "bg-trail-tint text-trail" : "bg-muted text-muted-foreground"}`}
  >
    {tested ? "Tested" : "Not tested yet"}
  </span>
);

export const Code = (props: { text: string; label: string; what: string }) => (
  <div className="mt-4">
    <Command {...props} />
  </div>
);

/** What happens in the browser is the same for every app. */
export const SignInNote = () => (
  <p>
    On the sign-in page, read the name of the app, what it asks for and where it sends you. Allow it only if you started
    this yourself.
  </p>
);

/** The same file on each system. `path` starts below the home folder. */
export const FilePlaces = ({ path }: { path: string }) => (
  <Table
    caption="Where the settings file is"
    head={["System", "File"]}
    rows={[
      ["Windows", <code key="w">{`%USERPROFILE%\\${path.replaceAll("/", "\\")}`}</code>],
      ["Mac and Linux", <code key="m">~/{path}</code>],
    ]}
  />
);

/** Class names are written out, because Tailwind reads them from the source. */
const systems = [
  { id: "os-windows", name: "Windows", shown: "group-has-[#os-windows:checked]/os:block", text: `setx ${KEY_VARIABLE} "${PLACEHOLDER}"` },
  { id: "os-mac", name: "Mac", shown: "group-has-[#os-mac:checked]/os:block", text: `echo 'export ${KEY_VARIABLE}="${PLACEHOLDER}"' >> ~/.zshrc` },
  { id: "os-linux", name: "Linux", shown: "group-has-[#os-linux:checked]/os:block", text: `echo 'export ${KEY_VARIABLE}="${PLACEHOLDER}"' >> ~/.bashrc` },
];

/** Keeps the key out of settings files, on each system. */
export const KeyVariable = () => (
  <>
    <p>
      Make a key under <Assistants />, then save it on your computer under the name <code>{KEY_VARIABLE}</code>. Run the
      line for your system, with your key in the marked place:
    </p>
    <div className="group/os mt-4">
      <fieldset className="flex w-fit gap-1 rounded-full bg-muted p-1 text-base">
        <legend className="sr-only">Your system</legend>
        {systems.map(({ id, name }, index) => (
          <label
            key={id}
            className="relative flex min-h-11 cursor-pointer items-center rounded-full px-4 font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground has-checked:bg-card has-checked:text-foreground has-checked:shadow-card has-focus-visible:ring-3 has-focus-visible:ring-ring/60 dark:has-checked:bg-accent"
          >
            <input type="radio" name="os" id={id} defaultChecked={index === 0} className="sr-only" />
            {name}
          </label>
        ))}
      </fieldset>
      {systems.map(({ id, shown, text }) => (
        <div key={id} className={`hidden ${shown}`}>
          <Code text={text} label="Terminal" what="Copy command" />
        </div>
      ))}
    </div>
    <p>
      Then open a new terminal and start the app from there. An app that you open from the Dock on a Mac cannot see this
      key.
    </p>
  </>
);

type Props = {
  page: PublicPage;
  app: AppInfo;
  /** The answer in one or two sentences. */
  lead: ReactNode;
  needs: ReactNode[];
  /** The sections that say how to connect. */
  children: ReactNode;
  prompt: string[];
  selfService?: boolean;
  check: ReactNode;
  errors: [string, ReactNode][];
  /** How to remove TapTrail in the app itself. */
  remove: ReactNode;
};

/** The guide for one app. Every guide has the same parts, so none can be forgotten. */
export function AppGuide({ page, app, lead, needs, children, prompt, selfService, check, errors, remove }: Props) {
  return (
    <DocsPage page={page}>
      <p className="mt-6">{lead}</p>
      <dl className="mt-6 grid gap-x-8 gap-y-4 rounded-xl border p-5 text-base sm:grid-cols-2 [&_dd]:mt-0.5 [&_dt]:text-muted-foreground">
        <div>
          <dt>Status</dt>
          <dd>
            <Status tested={app.tested} />
          </dd>
        </div>
        <div>
          <dt>Ways to connect</dt>
          <dd>{app.key ? "Sign-in or API key" : "Sign-in only"}</dd>
        </div>
        <div>
          <dt>Instructions last checked</dt>
          <dd>
            <time dateTime={APPS_CHECKED}>{readableDate(APPS_CHECKED)}</time>
          </dd>
        </div>
        <div>
          <dt>Official source</dt>
          <dd>
            <Out href={app.source}>{new URL(app.source).hostname}</Out>
          </dd>
        </div>
      </dl>
      {app.tested ? null : (
        <p className="mt-4 text-base text-muted-foreground">
          We wrote these steps from the official instructions, but have not tested {app.name} with the current sign-in yet.
        </p>
      )}

      <Section title="What you need">
        <ul>
          <li>A free TapTrail account</li>
          {needs.map((need, index) => (
            <li key={index}>{need}</li>
          ))}
        </ul>
      </Section>

      {children}

      <Section title="Setup prompt">
        <p>
          {selfService === false
            ? "The app cannot change its own settings, but it can guide you. Paste this into a chat:"
            : "Or let the app do it. Paste this into a chat with it, and check each change before you allow it:"}
        </p>
        <Code
          text={setupPrompt({ app: app.name, endpoint, source: app.source, steps: prompt, selfService })}
          label="Prompt"
          what="Copy prompt"
        />
        <p>Never paste a real key into a chat.</p>
      </Section>

      <Section title="Check that it works">
        {check}
        <p>
          Then ask “List my newest TapTrail links”. This changes nothing. A new account has no links yet, and the answer
          should say so.
        </p>
      </Section>

      <Section title="If something does not work">
        <Table
          caption="Problems and what to do"
          head={["You see", "What to do"]}
          rows={[
            ...errors,
            ...(app.key
              ? [["The API key is wrong or was revoked", <span key="k">Make a new key under <Assistants />, and put it in the place of the old one.</span>]]
              : []),
            ["Your sign-in is not valid any more", "The app was disconnected, or its sign-in is too old. Connect it from the app again, and select “Allow” when TapTrail asks."],
            ["It answers without using TapTrail", "Name it in your request: “shorten this with TapTrail”."],
          ]}
        />
      </Section>

      <Section title="Disconnect">
        {remove}
        <p>
          Also open <Assistants />. {app.key ? "Select Disconnect beside the app, or Revoke beside its key." : "Select Disconnect beside the app."}{" "}
          Its access ends at once. Links it made keep working.
        </p>
      </Section>
    </DocsPage>
  );
}
