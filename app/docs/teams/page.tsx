import type { Metadata } from "next";
import Link from "next/link";
import { DocsPage } from "@/components/docs-page";
import { inlineLink, Section, Table } from "@/components/text-page";
import { pageMetadata, pages } from "@/lib/pages";
import { INVITE_DAYS, MEMBERS_MAX, TEAMS_MAX } from "@/lib/teams/roles";

export const metadata: Metadata = pageMetadata(pages.teams);

export default function TeamsGuide() {
  return (
    <DocsPage page={pages.teams}>
      <p className="mt-6">
        A team has its own links, campaigns and QR codes. Everyone signs in with their own account, so nobody shares a
        password. Your own links stay separate, and no one in the team sees them.
      </p>

      <Section title="Make a team">
        <ol>
          <li>Open the menu with your initial, then <Link href="/dashboard/teams" className={inlineLink}>Teams</Link>.</li>
          <li>Enter a name and press “Make team”. You are its owner.</li>
          <li>Invite the first person, or press “Open its links” and start.</li>
        </ol>
        <p>You can be in {TEAMS_MAX} teams, and a team can have {MEMBERS_MAX} people.</p>
      </Section>

      <Section title="Invite someone">
        <p>
          Enter the address of their Google account and choose a role. TapTrail makes a link and shows it once. It sends no
          email, so pass the link on yourself.
        </p>
        <p>
          The link works one time, for {INVITE_DAYS} days, and only for the Google account with exactly this address. Anyone else
          who opens it cannot join. You can withdraw an open invite, and a new invite for the same address replaces the old one.
        </p>
      </Section>

      <Section title="Roles">
        <Table
          caption="What each role can do"
          head={["", "Owner", "Editor", "Viewer"]}
          rows={[
            ["See links and their numbers", "Yes", "Yes", "Yes"],
            ["Download CSV files and QR codes", "Yes", "Yes", "Yes"],
            ["Make, change and delete links", "Yes", "Yes", "No"],
            ["Campaigns, QR designs and CSV upload", "Yes", "Yes", "No"],
            ["Invite, remove and change roles", "Yes", "No", "No"],
            ["API keys of the team", "Yes", "No", "No"],
            ["Rename or close the team", "Yes", "No", "No"],
          ]}
        />
        <p>A new role counts at once, also for someone who has a page open. There can be more than one owner, and there is always at least one.</p>
      </Section>

      <Section title="Switch between your links and a team">
        <p>
          The button at the top of the dashboard says whose links you see. Press it to switch. New links go to the place that it
          shows. If you switch in another tab, TapTrail refuses to save in the old one, so a link never lands in the wrong place.
        </p>
      </Section>

      <Section title="What stays personal">
        <p>
          Your bio page, your passkeys, and the AI assistants you connect belong only to you. An assistant works with your own
          links and not with those of a team.
        </p>
      </Section>

      <Section title="When someone leaves">
        <p>
          They lose access at once, and API keys they made for the team stop. The links they made stay in the team and go on
          working. Everyone can leave, except the last owner, who first makes someone else an owner.
        </p>
      </Section>

      <Section title="Close a team">
        <p>
          Closing stops all links and QR codes of the team for everyone. Their names stay taken, so nobody else can use them. This
          cannot be undone.
        </p>
        <p>If you delete your account, teams in which you are alone close too. A team with other people first needs another owner.</p>
      </Section>
    </DocsPage>
  );
}
