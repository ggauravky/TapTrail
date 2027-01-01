import Link from "next/link";
import { Command } from "@/components/command";
import { buttonVariants } from "@/components/ui/button";
import { antigravityCommand, codexCommand, commandFor, GUIDE_APPS } from "@/lib/keys/connect";

type App = (typeof GUIDE_APPS)[number];
type Way = {
  id: string;
  /** Written out, because Tailwind reads class names from the source. */
  shown: string;
  steps: [title: string, text: string][];
  command: (endpoint: string) => string;
  label: string;
  what: string;
};

const ways: Record<App, Way> = {
  "Claude Code": {
    id: "connect-claude-code",
    shown: "group-has-[#connect-claude-code:checked]/connect:block",
    steps: [
      ["Make a key", "Sign in, open Assistants, and name the key after your device."],
      ["Run one command", "TapTrail shows it with your key already in it."],
      ["Ask", "Type /mcp to see that TapTrail is connected, then write what you want."],
    ],
    command: (endpoint) => commandFor(endpoint),
    label: "Terminal",
    what: "Copy command",
  },
  Codex: {
    id: "connect-codex",
    shown: "group-has-[#connect-codex:checked]/connect:block",
    steps: [
      ["Run two commands", "The first adds TapTrail. The second opens your browser."],
      ["Sign in", "Sign in to TapTrail there and allow access. You need no key."],
      ["Ask", "Type /mcp in Codex to see that TapTrail is connected, then write what you want."],
    ],
    command: codexCommand,
    label: "Terminal",
    what: "Copy commands",
  },
  Antigravity: {
    id: "connect-antigravity",
    shown: "group-has-[#connect-antigravity:checked]/connect:block",
    steps: [
      ["Make a key", "Sign in, open Assistants, and name the key after your device."],
      ["Run one command", "Put your key in the marked place."],
      ["Ask", "Run agy mcp list to see that TapTrail is there, then write what you want."],
    ],
    command: (endpoint) => antigravityCommand(endpoint),
    label: "Terminal",
    what: "Copy command",
  },
  "Gemini app": {
    id: "connect-gemini-app",
    shown: "group-has-[#connect-gemini-app:checked]/connect:block",
    steps: [
      ["Add a custom app", "On the Gemini website, open Settings, Connected Apps, Custom apps. Paste the address below."],
      ["Sign in", "Sign in to TapTrail there and allow access. You need no key."],
      ["Ask", "Type @ to choose TapTrail, then write what you want. Google offers custom apps only to some accounts."],
    ],
    command: (endpoint) => endpoint,
    label: "Server address",
    what: "Copy address",
  },
};

/** The tabs are radio buttons and CSS, so they work before any script has loaded. */
export function LandingConnect({ endpoint }: { endpoint: string }) {
  return (
    <div className="group/connect mt-10 sm:mt-12">
      <fieldset className="mx-auto grid max-w-md grid-cols-2 gap-1 rounded-[1.75rem] bg-muted p-1 sm:flex sm:w-fit sm:max-w-none sm:rounded-full">
        <legend className="sr-only">Your app</legend>
        {GUIDE_APPS.map((app, index) => (
          <label
            key={app}
            className="relative flex min-h-11 cursor-pointer items-center justify-center rounded-full px-5 font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground has-checked:bg-card has-checked:text-foreground has-checked:shadow-card has-focus-visible:ring-3 has-focus-visible:ring-ring/60 dark:has-checked:bg-accent"
          >
            <input type="radio" name="connect" id={ways[app].id} defaultChecked={index === 0} className="sr-only" />
            {app}
          </label>
        ))}
      </fieldset>
      {GUIDE_APPS.map((app) => {
        const { id, shown, steps, command, label, what } = ways[app];
        return (
          <div key={app} className={`mt-10 hidden ${shown}`}>
            <ol className="grid border-y max-md:divide-y md:grid-cols-3 md:divide-x">
              {steps.map(([title, text], index) => (
                <li key={title} className="py-6 md:px-8 md:py-8 md:first:pl-0 md:last:pr-0">
                  <span aria-hidden="true" className="grid size-8 place-items-center rounded-full bg-trail-tint text-sm font-semibold text-trail">
                    {index + 1}
                  </span>
                  <h3 className="mt-4 text-xl font-semibold tracking-tight">{title}</h3>
                  <p className="mt-1.5 max-w-[36ch] text-pretty text-muted-foreground">{text}</p>
                </li>
              ))}
            </ol>
            <div className="mt-8">
              <Command text={command(endpoint)} label={label} what={what} />
            </div>
            <div className="mt-4 text-center">
              <Link
                href={`/docs/mcp/${id.replace("connect-", "")}`}
                prefetch={false}
                className="inline-flex min-h-11 items-center rounded-sm font-medium underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/60"
              >
                Full guide for {app}
              </Link>
            </div>
          </div>
        );
      })}
      <div className="mt-8 text-center">
        <Link href="/dashboard/assistants" prefetch={false} className={buttonVariants({ variant: "outline", size: "lg" })}>
          Open Assistants
        </Link>
      </div>
    </div>
  );
}
