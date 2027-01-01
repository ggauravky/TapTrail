"use client";

import { Check, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Field } from "@/components/field";
import { toast } from "@/components/toaster";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { answer } from "@/lib/answer";
import { findLinks, removeCampaign, saveCampaign, type CampaignState, type FoundLink } from "@/lib/campaigns/actions";
import { moveLinks } from "@/lib/links/actions";
import { shownSpace } from "@/lib/teams/shown";

type Existing = { id: string; name: string; note: string | null };

function CampaignForm({ campaign, onDone }: { campaign?: Existing; onDone: () => void }) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [name, setName] = useState(campaign?.name ?? "");
  const [note, setNote] = useState(campaign?.note ?? "");
  const [requestKey] = useState(() => crypto.randomUUID());
  const [state, action, pending] = useActionState<CampaignState, FormData>(async (previous, data) => {
    data.set("space", shownSpace());
    const reply: CampaignState = await answer(saveCampaign(campaign?.id ?? null, previous, data));
    if (reply.ok) {
      onDone();
      if (campaign) toast("Changes saved.");
      else router.push(`/dashboard/campaigns/${reply.id}` as never);
    }
    return reply;
  }, {});
  useEffect(() => {
    if (state.at) form.current?.querySelector<HTMLInputElement>("[aria-invalid=true]")?.focus();
  }, [state.at]);
  return (
    <form ref={form} action={action} noValidate className="space-y-5">
      <input type="hidden" name="requestKey" value={requestKey} />
      <Field name="name" label="Name" required maxLength={60} autoComplete="off" placeholder="Summer festival" value={name} onChange={(event) => setName(event.target.value)} error={state.errors?.name} />
      <Field name="note" label="Note (optional)" maxLength={300} autoComplete="off" value={note} onChange={(event) => setNote(event.target.value)} error={state.errors?.note} hint="Only people who can see these links read it." />
      {state.message && !state.ok ? <p role="alert" className="text-destructive">{state.message}</p> : null}
      <Button type="submit" size="lg" disabled={pending} className="w-full">
        {pending ? "Saving…" : campaign ? "Save changes" : "Create campaign"}
      </Button>
    </form>
  );
}

export function NewCampaign({ label = "New campaign" }: { label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>
        <Plus aria-hidden="true" />
        {label}
      </DialogTrigger>
      <DialogContent title="New campaign" description="A group of links with one goal, such as an event or a product launch.">
        <CampaignForm onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

/** Edit and remove, for the campaign's own page. */
export function CampaignTools({ campaign }: { campaign: Existing }) {
  const [open, setOpen] = useState<"edit" | "remove" | null>(null);
  const [pending, start] = useTransition();
  const remove = () =>
    start(async () => {
      try {
        const reply = await answer(removeCampaign(campaign.id));
        if (reply.message) toast(reply.message, "error");
      } catch (redirect) {
        toast("Campaign removed. Its links are as before.");
        throw redirect;
      }
    });
  return (
    <>
      <Button variant="outline" onClick={() => setOpen("edit")}>
        <Pencil aria-hidden="true" />
        Edit
      </Button>
      <Button variant="danger" onClick={() => setOpen("remove")}>
        <Trash2 aria-hidden="true" />
        Remove
      </Button>
      <Dialog open={open === "edit"} onOpenChange={(next) => setOpen(next ? "edit" : null)}>
        <DialogContent title="Edit campaign">
          <CampaignForm campaign={campaign} onDone={() => setOpen(null)} />
        </DialogContent>
      </Dialog>
      <Dialog open={open === "remove"} onOpenChange={(next) => (pending ? undefined : setOpen(next ? "remove" : null))}>
        <DialogContent title="Remove this campaign?" description={campaign.name}>
          <p className="text-pretty">Its links and QR codes go on working, and all clicks stay with each link. Only the group is gone, and you cannot bring it back.</p>
          <div className="mt-6 grid grid-cols-2 gap-2">
            <Button variant="outline" size="lg" disabled={pending} onClick={() => setOpen(null)}>
              Cancel
            </Button>
            <Button variant="destructive" size="lg" disabled={pending} onClick={remove}>
              {pending ? "Removing…" : "Remove"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function LinkFinder({ campaignId }: { campaignId: string }) {
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<FoundLink[] | null>(null);
  const [problem, setProblem] = useState<string>();
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    const pause = setTimeout(
      async () => {
        const reply: Awaited<ReturnType<typeof findLinks>> = await answer(findLinks(campaignId, query));
        if (!current) return;
        setProblem(reply.message);
        if (reply.links) setFound(reply.links);
      },
      query ? 300 : 0,
    );
    return () => {
      current = false;
      clearTimeout(pause);
    };
  }, [campaignId, query]);

  const toggle = async (link: FoundLink) => {
    setBusy(link.id);
    const reply = await answer(moveLinks([link.id], undefined, link.here ? "" : campaignId));
    setBusy(null);
    if (!reply.ok) return toast(reply.message ?? "This did not work. Try again.", "error");
    setFound((links) => links?.map((other) => (other.id === link.id ? { ...other, here: !link.here, campaign: null } : other)) ?? null);
  };

  return (
    <>
      <div className="relative">
        <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input type="search" aria-label="Search your links" placeholder="Search by name, address or tag" value={query} maxLength={100} onChange={(event) => setQuery(event.target.value)} className="h-12 bg-background pl-10 text-base md:text-base" />
      </div>
      {problem ? <p role="alert" className="mt-3 text-destructive">{problem}</p> : null}
      <div aria-busy={found === null} className="mt-3 min-h-64">
        {found === null && !problem ? <p role="status" className="py-8 text-center text-muted-foreground">Loading your links…</p> : null}
        {found?.length === 0 ? <p role="status" className="py-8 text-center text-muted-foreground">No link matches.</p> : null}
        <ul className="divide-y">
          {found?.map((link) => (
            <li key={link.id} className="flex items-center gap-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{link.code}</p>
                <p className="truncate text-sm text-muted-foreground">{link.campaign ? `Now in “${link.campaign}”` : link.destination}</p>
              </div>
              <Button
                variant={link.here ? "secondary" : "outline"}
                aria-pressed={link.here}
                aria-label={link.here ? `Take ${link.code} out` : `Add ${link.code}`}
                disabled={busy !== null}
                onClick={() => void toggle(link)}
              >
                {link.here ? <Check aria-hidden="true" /> : <Plus aria-hidden="true" />}
                {link.here ? "Added" : link.campaign ? "Move here" : "Add"}
              </Button>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

export function AddLinks({ campaignId }: { campaignId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" />}>
        <Plus aria-hidden="true" />
        Add links
      </DialogTrigger>
      <DialogContent title="Add links" description="Shows your 20 newest links. Search to find older ones.">
        <LinkFinder campaignId={campaignId} />
      </DialogContent>
    </Dialog>
  );
}
