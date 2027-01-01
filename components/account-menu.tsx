"use client";

import { LogOut, UserRound, UsersRound } from "lucide-react";
import Link from "next/link";
import { startTransition } from "react";
import { Initial } from "@/components/initial";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/ui/menu";
import { signOut } from "@/lib/sign-in/actions";

export function AccountMenu({ name, email }: { name: string; email: string }) {
  return (
    <Menu>
      <MenuTrigger
        aria-label={`Account of ${name || email}`}
        className="group flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/60"
      >
        <Initial name={name} email={email} className="transition-colors group-hover:bg-primary-hover" />
      </MenuTrigger>
      <MenuContent>
        <div className="mb-1.5 max-w-64 border-b px-3 pt-1.5 pb-3">
          {name ? <p className="truncate font-semibold">{name}</p> : null}
          <p className="truncate text-sm text-muted-foreground" title={email}>{email}</p>
        </div>
        <MenuItem render={<Link href="/dashboard/account" />}>
          <UserRound aria-hidden="true" />
          Account
        </MenuItem>
        <MenuItem render={<Link href="/dashboard/teams" />}>
          <UsersRound aria-hidden="true" />
          Teams
        </MenuItem>
        <MenuItem onClick={() => startTransition(() => signOut())}>
          <LogOut aria-hidden="true" />
          Sign out
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
