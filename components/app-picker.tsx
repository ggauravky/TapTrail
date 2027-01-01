import Link from "next/link";
import { Command } from "@/components/command";
import { apps } from "@/lib/docs/apps";

/** Written out, because Tailwind reads class names from the source. A test checks that each app has one. */
const shown: Record<string, string> = {
  "claude-code": "group-has-[#pick-claude-code:checked]/pick:block",
  codex: "group-has-[#pick-codex:checked]/pick:block",
  antigravity: "group-has-[#pick-antigravity:checked]/pick:block",
  "gemini-app": "group-has-[#pick-gemini-app:checked]/pick:block",
  "claude-app": "group-has-[#pick-claude-app:checked]/pick:block",
  chatgpt: "group-has-[#pick-chatgpt:checked]/pick:block",
  cursor: "group-has-[#pick-cursor:checked]/pick:block",
  "vs-code": "group-has-[#pick-vs-code:checked]/pick:block",
  "gemini-cli": "group-has-[#pick-gemini-cli:checked]/pick:block",
  other: "group-has-[#pick-other:checked]/pick:block",
};

const link =
  "inline-flex min-h-11 items-center rounded-sm font-semibold underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/60";

const Badge = ({ tested }: { tested: boolean }) => (
  <span
    className={`rounded-full px-2.5 py-0.5 text-[0.9375rem] font-medium ${tested ? "bg-trail-tint text-trail" : "bg-muted text-muted-foreground"}`}
  >
    {tested ? "Tested" : "Not tested yet"}
  </span>
);

const Steps = ({ steps }: { steps: string[] }) => (
  <ol className="mt-5 space-y-3">
    {steps.map((step, index) => (
      <li key={step} className="flex gap-3">
        <span
          aria-hidden="true"
          className="grid size-7 shrink-0 place-items-center rounded-full bg-trail-tint text-sm font-semibold text-trail"
        >
          {index + 1}
        </span>
        <span className="max-w-[62ch] min-w-0 pt-0.5 text-pretty">{step}</span>
      </li>
    ))}
  </ol>
);

/**
 * Choose an app and see how to connect it. The tabs are radio buttons and CSS,
 * so they work before any script has loaded.
 */
export function AppPicker({ endpoint }: { endpoint: string }) {
  return (
    <div className="group/pick rounded-xl border bg-card p-4 shadow-card sm:p-6">
      <fieldset className="grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap">
        <legend className="sr-only">Your app</legend>
        {[...apps.map(({ id, name }) => ({ id, name })), { id: "other", name: "Other apps" }].map(({ id, name }, index) => (
          <label
            key={id}
            className="relative flex min-h-11 cursor-pointer items-center justify-center rounded-full border px-4 text-center font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground has-checked:border-foreground has-checked:bg-foreground has-checked:text-background has-focus-visible:ring-3 has-focus-visible:ring-ring/60"
          >
            <input type="radio" name="pick-app" id={`pick-${id}`} defaultChecked={index === 0} className="sr-only" />
            {name}
          </label>
        ))}
      </fieldset>
      {apps.map(({ id, name, tested, signIn, key, limit, steps, copy }) => (
        <div key={id} className={`mt-6 hidden ${shown[id]}`}>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h3 className="text-xl font-semibold tracking-tight">{name}</h3>
            <Badge tested={tested} />
          </div>
          <p className="mt-1.5 text-pretty text-muted-foreground">
            {signIn && key ? "Connects with a sign-in or an API key." : "Connects with a sign-in only."}
            {limit ? ` ${limit.replace(/\.$/, "")}.` : ""}
          </p>
          <Steps steps={steps} />
          <div className="mt-5">
            <Command text={copy.text(endpoint)} label={copy.label} what={copy.what} />
          </div>
          <Link href={`/docs/mcp/${id}`} prefetch={false} className={`${link} mt-3`}>
            Full guide for {name}
          </Link>
        </div>
      ))}
      <div className={`mt-6 hidden ${shown.other}`}>
        <h3 className="text-xl font-semibold tracking-tight">Other apps</h3>
        <p className="mt-1.5 max-w-[62ch] text-pretty text-muted-foreground">
          An app can work if it connects to remote MCP servers over Streamable HTTP, and lets you sign in or set a header. We
          have not tested others.
        </p>
        <Steps
          steps={[
            "Add a remote MCP server with the address below. Some apps call it a custom connector.",
            "Sign in to TapTrail when the app opens the page, and allow access.",
            "If the app asks for a header instead, make a key under Assistants and send it as “Authorization: Bearer”.",
          ]}
        />
        <div className="mt-5">
          <Command text={endpoint} label="Server address" what="Copy address" />
        </div>
        <Link href="/docs/mcp/other-apps" prefetch={false} className={`${link} mt-3`}>
          What an app must support
        </Link>
      </div>
    </div>
  );
}
