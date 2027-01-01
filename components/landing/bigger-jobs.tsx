import { Check, CircleAlert, Minus } from "lucide-react";
import { choice, Heading, More, Part, Sample, wrap } from "@/components/landing/parts";
import { ROLE_TABLE } from "@/lib/docs/role-table";
import { ROWS_MAX } from "@/lib/imports/limits";
import { campaign, fileRows, total } from "@/lib/landing/sample";
import { checkAddress } from "@/lib/links/address";
import { pages } from "@/lib/pages";
import { cn } from "cn";

const people = [
  { id: "role-owner", shown: "group-has-[#role-owner:checked]/team:block", name: "Gaurav", role: "Owner", at: 1 },
  { id: "role-editor", shown: "group-has-[#role-editor:checked]/team:block", name: "Teammate", role: "Editor", at: 2 },
  { id: "role-viewer", shown: "group-has-[#role-viewer:checked]/team:block", name: "Client", role: "Viewer", at: 3 },
] as const;

const rows = fileRows.map((row) => ({ ...row, checked: checkAddress(row.destination, []) }));

const Text = ({ title, text, href, more }: { title: string; text: string; href: string; more: string }) => (
  <div>
    <h3 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h3>
    <p className="mt-3 max-w-[46ch] text-lg text-pretty text-muted-foreground">{text}</p>
    <More href={href} className="mt-2">
      {more}
    </More>
  </div>
);

export const BiggerJobs = () => (
  <Part id="together" ground="page">
    <div className={wrap}>
      <Heading id="together" title="For the whole event, the whole team, the whole list." />

      <div className="mt-14 grid items-center gap-10 sm:mt-20 lg:grid-cols-2 lg:gap-20">
        <Text title="Campaigns" text="Put links that belong together in a campaign and compare it with the last one." href={pages.campaigns.path} more="How campaigns work" />
        <div className="grid grid-cols-[minmax(0,1fr)_3rem_auto] items-center sm:grid-cols-[minmax(0,1fr)_5rem_auto]" data-enter="">
          <ul className="space-y-4">
            {campaign.links.map((link) => (
              <li key={link.name} className="flex h-16 items-center justify-between gap-3 rounded-xl border bg-card px-4 shadow-card">
                <span className="truncate font-semibold">/{link.name}</span>
                <span className="tabular-nums">{total(link)}</span>
              </li>
            ))}
          </ul>
          {/* The ends of the lines meet the middle of both cards: 32 and 112 of 144 pixels. */}
          <svg aria-hidden="true" viewBox="0 0 80 144" preserveAspectRatio="none" className="h-36 w-full fill-none stroke-trail stroke-2">
            <path vectorEffect="non-scaling-stroke" d="M0 32C50 32 30 72 80 72M0 112C50 112 30 72 80 72" />
          </svg>
          <div className="rounded-2xl bg-landing-green px-5 py-6 text-white sm:px-7 sm:py-8">
            <p className="text-landing-green-soft">{campaign.name}</p>
            <p className="mt-1 text-4xl font-bold tracking-tight tabular-nums sm:text-5xl">{campaign.clicks}</p>
            <p>clicks</p>
          </div>
        </div>
      </div>

      <div className="group/team mt-16 grid items-center gap-10 border-t pt-16 sm:mt-24 sm:pt-24 lg:grid-cols-[1.15fr_1fr] lg:gap-20">
        <div className="min-w-0 rounded-2xl border bg-card p-4 shadow-card sm:p-7 max-lg:order-last" data-enter="">
          <fieldset className="grid grid-cols-3 gap-1 rounded-[1.5rem] bg-muted p-1">
            <legend className="sr-only">A person in the team</legend>
            {people.map(({ id, name, role }, index) => (
              <label key={id} className={cn("relative", choice, "min-h-16 flex-col px-2 text-center leading-snug")}>
                <input type="radio" name="role" id={id} defaultChecked={index === 1} autoComplete="off" className="sr-only" />
                <span className="font-semibold">{name}</span>
                <span className="text-sm font-normal">{role}</span>
              </label>
            ))}
          </fieldset>
          <div role="status">
            {people.map(({ id, shown, name, at }) => (
              <ul key={id} aria-label={`${name}: what this role may do`} className={cn("mt-4 hidden divide-y px-1", shown)}>
                {ROLE_TABLE.map((row) => {
                  const may = row[at] === "Yes";
                  return (
                    <li key={row[0]} className={cn("flex min-h-12 items-center gap-3 py-2", !may && "text-muted-foreground")}>
                      {may ? <Check aria-hidden="true" className="size-5 shrink-0 text-trail" /> : <Minus aria-hidden="true" className="size-5 shrink-0" />}
                      <span>
                        {row[0]}
                        <span className="sr-only">: {row[at]}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            ))}
          </div>
        </div>
        <Text title="Teams" text="Work on the same links, each with your own account. Nobody shares a password." href={pages.teams.path} more="How teams work" />
      </div>

      <div className="mt-16 border-t pt-16 sm:mt-24 sm:pt-24">
        <Text
          title="CSV upload"
          text={`Up to ${ROWS_MAX} links from one file. You see every problem before anything is made.`}
          href={pages.csv.path}
          more="How to upload a file"
        />
        <ol className="mt-8 divide-y overflow-hidden rounded-2xl border bg-card shadow-card" data-enter="rows">
          {rows.map(({ name, destination, checked }, index) => (
            <li key={name} className={cn("grid items-center gap-x-6 gap-y-1 px-4 py-3.5 sm:px-6 md:grid-cols-[2rem_minmax(0,1.2fr)_minmax(0,1fr)]", !checked.ok && "bg-destructive/5")}>
              <span className="text-sm text-muted-foreground tabular-nums max-md:hidden">{index + 2}</span>
              <span className="min-w-0 truncate text-muted-foreground">{destination}</span>
              {checked.ok ? (
                <span className="flex items-center gap-2.5 font-semibold">
                  <span aria-hidden="true" className="h-4.5 w-2 rounded-[2px] bg-trail" />/{name}
                </span>
              ) : (
                <span className="flex gap-2 font-medium text-destructive">
                  <CircleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
                  {checked.error}
                </span>
              )}
            </li>
          ))}
        </ol>
        <Sample className="mt-3" />
      </div>
    </div>
  </Part>
);
