import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Badge, count, Empty, ListSkeleton, NextPage, one, PageTitle, rowList, SearchBar, Tabs, textLink } from "@/components/admin";
import { UserSwitch } from "@/components/admin-controls";
import { LocalTime } from "@/components/local-time";
import { requireAdmin } from "@/lib/admin/access";
import { PAGE, searchUsers } from "@/lib/admin/queries";
import { cn } from "cn";

export const metadata: Metadata = { title: "Users" };
const path = "/admin/users";

async function Users({ searchParams }: Pick<PageProps<"/admin/users">, "searchParams">) {
  await requireAdmin();
  const params = await searchParams;
  const q = one(params.q);
  const show = one(params.show) === "blocked" ? "blocked" : "";
  const page = Math.min(Math.max(Math.trunc(Number(one(params.page))) || 1, 1), 1000);
  const { users, total } = await searchUsers(q, show || "all", page);

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBar path={path} label="Search users" placeholder="Search by email, name or user ID" query={q} keep={{ show }} />
        <Tabs label="Show" path={path} params={{ q }} name="show" current={show} options={[["", "All"], ["blocked", "Blocked"]]} />
      </div>
      {users.length === 0 ? (
        <Empty title={show ? "No blocked users here" : "No users found"}>
          {q ? "Check the spelling, or search for part of the email address." : null}
        </Empty>
      ) : (
        <ul className={rowList}>
          {users.map((user) => (
            <li key={user.id} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:gap-4 sm:px-5">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <Link href={`/admin/users/${encodeURIComponent(user.id)}`} className={cn(textLink, "min-w-0 text-[1.0625rem] font-semibold break-all")}>
                    {user.email}
                  </Link>
                  {user.isAdmin ? <Badge>Admin</Badge> : null}
                  {user.blocked ? <Badge alert>Blocked</Badge> : null}
                </p>
                <p className="mt-0.5 flex flex-wrap gap-x-4 text-sm text-muted-foreground tabular-nums">
                  <Link href={`/admin/links?owner=${encodeURIComponent(user.id)}`} className={textLink}>
                    {count(user.links, "link")}
                  </Link>
                  <span>{count(user.clicks, "click")}</span>
                  <span>
                    Joined <LocalTime iso={user.joined} />
                  </span>
                  <span>{user.lastActive ? <>Active <LocalTime iso={user.lastActive} /></> : "No activity recorded"}</span>
                </p>
              </div>
              {user.isAdmin && !user.blocked ? null : (
                <div className="shrink-0">
                  <UserSwitch id={user.id} email={user.email} blocked={user.blocked} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {page * PAGE < total ? (
        <NextPage path={path} params={{ q, show, page: String(page + 1) }} label="Older accounts" />
      ) : null}
    </>
  );
}

export default function UsersPage({ searchParams }: PageProps<"/admin/users">) {
  return (
    <>
      <PageTitle title="Users">
        Blocking someone stops all their links and keeps them from making new ones.
      </PageTitle>
      <Suspense fallback={<ListSkeleton />}>
        <Users searchParams={searchParams} />
      </Suspense>
    </>
  );
}
