"use client";

import { Check, ChevronsUpDown, Settings2, UserRound, UsersRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";
import { toast } from "@/components/toaster";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/ui/menu";
import { chooseSpace, chosenSpace, PERSONAL, setShown } from "@/lib/teams/shown";

/**
 * Keeps this tab honest: after a switch in another tab, it shows the other place as soon
 * as someone comes back to it, and forms say which place they were opened in.
 */
export function SpaceWatch({ shown }: { shown: string }) {
  const router = useRouter();
  useEffect(() => {
    setShown(shown);
    const look = () => {
      if (document.visibilityState === "visible" && chosenSpace() !== shown) router.refresh();
    };
    document.addEventListener("visibilitychange", look);
    window.addEventListener("focus", look);
    return () => {
      document.removeEventListener("visibilitychange", look);
      window.removeEventListener("focus", look);
    };
  }, [router, shown]);
  return null;
}

/** Opens another place on its first page: a page of the old one may not exist there. */
export function useSwitchSpace() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const open = (space: string, name: string, path = "/dashboard") =>
    start(() => {
      chooseSpace(space);
      router.push(path as never);
      router.refresh();
      toast(space === PERSONAL ? "You see your own links." : `You see the links of ${name}.`);
    });
  return [open, pending] as const;
}

export function SpaceMenu({ shown, teams }: { shown: string; teams: { id: string; name: string }[] }) {
  const [open, pending] = useSwitchSpace();
  const name = teams.find((team) => team.id === shown)?.name ?? "Your links";
  const places = [{ id: PERSONAL, name: "Your links", Icon: UserRound }, ...teams.map((team) => ({ ...team, Icon: UsersRound }))];
  return (
    <Menu>
      <MenuTrigger
        data-slot="space-menu"
        aria-label={`You see: ${name}. Switch`}
        aria-busy={pending}
        className="flex h-10 max-w-40 min-w-0 shrink cursor-pointer items-center gap-1.5 rounded-full border bg-card px-3 text-[0.9375rem] font-medium outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60 max-sm:max-w-28 max-sm:px-2.5"
      >
        <span className="truncate">{name}</span>
        <ChevronsUpDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      </MenuTrigger>
      <MenuContent>
        {places.map(({ id, name, Icon }) => (
          <MenuItem key={id} aria-current={id === shown ? "true" : undefined} onClick={() => (id === shown ? undefined : open(id, name))}>
            <Icon aria-hidden="true" />
            <span className="max-w-56 truncate">{name}</span>
            {id === shown ? <Check aria-hidden="true" className="ml-auto" /> : null}
          </MenuItem>
        ))}
        <MenuItem className="mt-1.5 rounded-t-none border-t" render={<Link href="/dashboard/teams" />}>
          <Settings2 aria-hidden="true" />
          Manage teams
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
