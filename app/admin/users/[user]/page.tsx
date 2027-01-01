import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { Badge, count, rowList, textLink } from "@/components/admin";
import { CloseUserAccess, SignOutUser, UserSwitch } from "@/components/admin-controls";
import { StatsSkeleton } from "@/components/links-states";
import { LocalDate, LocalTime } from "@/components/local-time";
import { StatStrip } from "@/components/stats";
import { requireAdmin } from "@/lib/admin/access";
import { actionNames, type ActionName } from "@/lib/admin/log";
import { isTeamId, isUserId } from "@/lib/admin/people";
import { getUser } from "@/lib/admin/security";
import { cn } from "cn";

export const metadata: Metadata = { title: "User" };
const number = new Intl.NumberFormat("en");

async function User({ params }: Pick<PageProps<"/admin/users/[user]">, "params">) {
  await requireAdmin();
  const id = decodeURIComponent((await params).user);
  if (isTeamId(id)) redirect(`/admin/teams?q=${id}`);
  const user = isUserId(id) ? await getUser(id) : null;
  if (!user) notFound();
  const { person, blocked, deleted } = user;
  const email = person?.email ?? id;
  const page = encodeURIComponent(id);

  return (
    <div className="space-y-10">
      <div>
        <h1 className="flex flex-wrap items-center gap-x-3 gap-y-1 text-3xl leading-tight font-semibold tracking-tight sm:text-4xl">
          <span className="min-w-0 break-all">{person?.email ?? "Deleted account"}</span>
          {person?.isAdmin ? <Badge>Admin</Badge> : null}
          {blocked ? <Badge alert>Blocked</Badge> : null}
          {deleted ? <Badge>Deleted</Badge> : null}
        </h1>
        <p className="mt-2 flex flex-wrap gap-x-4 text-muted-foreground">
          {person ? <span>Joined <LocalDate iso={person.joined} /></span> : null}
          <span>{user.lastActive ? <>Active <LocalTime iso={user.lastActive} /></> : "No activity recorded"}</span>
          <Link href={`/admin/links?owner=${page}`} className={cn(textLink, "underline")}>Links</Link>
          {user.page ? <Link href={`/admin/pages?owner=${page}`} className={cn(textLink, "underline")}>Bio page</Link> : null}
          {user.keys + user.apps > 0 ? (
            <Link href={`/admin/assistants/${page}`} className={cn(textLink, "underline")}>Assistant use</Link>
          ) : null}
        </p>
      </div>

      <StatStrip
        stats={[
          { label: "Links", value: number.format(user.links), note: count(user.clicks, "click") },
          {
            label: "Signed in on",
            value: count(user.sessions, "device"),
            note: user.lastSignIn ? <>Last sign-in <LocalTime iso={user.lastSignIn} /></> : undefined,
          },
          { label: "Keys and apps", value: number.format(user.keys + user.apps), note: `${count(user.keys, "API key")}, ${count(user.apps, "app")}` },
          { label: "Reports", value: number.format(user.reports), note: "About their links and page" },
        ]}
      />

      {person ? (
        <section aria-labelledby="actions" className="space-y-3">
          <h2 id="actions" className="text-2xl font-semibold tracking-tight">Protect or stop this account</h2>
          <p className="max-w-prose text-pretty text-muted-foreground">
            If someone else got into it, sign it out and turn off its keys. Block it only if the person breaks the rules: that stops all their links.
          </p>
          <div className="flex flex-wrap gap-2">
            <SignOutUser id={id} email={email} />
            <CloseUserAccess id={id} email={email} />
            {person.isAdmin && !blocked ? null : <UserSwitch id={id} email={email} blocked={blocked} />}
          </div>
        </section>
      ) : null}

      <section aria-labelledby="limits" className="space-y-3">
        <h2 id="limits" className="text-2xl font-semibold tracking-tight">Limits reached, last 30 days</h2>
        {user.limits.length === 0 ? (
          <p>None.</p>
        ) : (
          <ul className={rowList}>
            {user.limits.map((limit) => (
              <li key={limit.kind} className="flex flex-wrap items-baseline justify-between gap-x-4 px-4 py-3 sm:px-5">
                <span className="font-semibold">{limit.name}</span>
                <span className="text-sm text-muted-foreground tabular-nums">
                  {count(limit.count, "time")}, last <LocalTime iso={limit.last} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="log" className="space-y-3">
        <h2 id="log" className="text-2xl font-semibold tracking-tight">What admins did</h2>
        {user.actions.length === 0 ? (
          <p>Nothing with this account. Changes to its links are in the <Link href="/admin/log" className={cn(textLink, "underline")}>log</Link>.</p>
        ) : (
          <ul className={rowList}>
            {user.actions.map((row) => (
              <li key={row.key} className="flex flex-wrap items-baseline justify-between gap-x-4 px-4 py-3 sm:px-5">
                <span className="font-semibold">{actionNames[row.action as ActionName] ?? row.action}</span>
                <span className="text-sm break-all text-muted-foreground"><LocalTime iso={row.at} />, {row.adminEmail}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function UserPage({ params }: PageProps<"/admin/users/[user]">) {
  return (
    <Suspense fallback={<StatsSkeleton />}>
      <User params={params} />
    </Suspense>
  );
}
