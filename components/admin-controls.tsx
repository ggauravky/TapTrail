"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Field } from "@/components/field";
import { toast } from "@/components/toaster";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import {
  blockDomain,
  dismissReports,
  setLinkBlocked,
  setUserBlocked,
  unblockDomain,
  type Reply,
} from "@/lib/admin/actions";

function useAction(run: () => Promise<Reply>) {
  const [pending, start] = useTransition();
  const go = (after?: () => void) =>
    start(async () => {
      const reply = await run().catch(() => ({ ok: false, message: "TapTrail did not answer. Try again." }));
      toast(reply.message, reply.ok ? "done" : "error");
      after?.();
    });
  return [pending, go] as const;
}

/** Stopping something asks first and says what will happen; undoing it does not. */
function ConfirmButton({
  label,
  title,
  text,
  about,
  run,
}: {
  label: string;
  title: string;
  text: string;
  about: string;
  run: () => Promise<Reply>;
}) {
  const [open, setOpen] = useState(false);
  const [pending, go] = useAction(run);
  return (
    <>
      <Button variant="destructive" aria-label={`${label}: ${about}`} onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title={title} description={about}>
          <p className="text-pretty">{text}</p>
          <div className="mt-6 grid grid-cols-2 gap-2">
            <Button variant="outline" size="lg" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" size="lg" disabled={pending} onClick={() => go(() => setOpen(false))}>
              {pending ? "Saving…" : label}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function PlainButton({ label, about, run }: { label: string; about: string; run: () => Promise<Reply> }) {
  const [pending, go] = useAction(run);
  return (
    <Button variant="outline" disabled={pending} aria-label={`${label}: ${about}`} onClick={() => go()}>
      {pending ? "Saving…" : label}
    </Button>
  );
}

export const LinkSwitch = ({ id, code, blocked }: { id: string; code: string; blocked: boolean }) =>
  blocked ? (
    <PlainButton label="Restore" about={code} run={() => setLinkBlocked(id, false)} />
  ) : (
    <ConfirmButton
      label="Disable"
      title="Disable this link?"
      about={code}
      text="It stops working at once, for everyone. Its owner sees that TapTrail disabled it and cannot turn it back on. You can restore it later."
      run={() => setLinkBlocked(id, true)}
    />
  );

export const UserSwitch = ({ id, email, blocked }: { id: string; email: string; blocked: boolean }) =>
  blocked ? (
    <PlainButton label="Unblock" about={email} run={() => setUserBlocked(id, false)} />
  ) : (
    <ConfirmButton
      label="Block"
      title="Block this user?"
      about={email}
      text="All their links stop working at once, and they cannot make new ones. Unblocking brings back every link as it was."
      run={() => setUserBlocked(id, true)}
    />
  );

export const DismissReports = ({ linkId, code }: { linkId: string; code: string }) => (
  <PlainButton label="Dismiss" about={`reports for ${code}`} run={() => dismissReports(linkId)} />
);

export const UnblockDomain = ({ domain }: { domain: string }) => (
  <PlainButton label="Unblock" about={domain} run={() => unblockDomain(domain)} />
);

export function DomainForm() {
  const [reply, action, pending] = useActionState(blockDomain, null);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (reply && !reply.ok) form.current?.querySelector("input")?.focus();
  }, [reply]);
  return (
    <form ref={form} action={action} noValidate className="max-w-xl">
      <Field
        name="domain"
        label="Block a domain"
        placeholder="example.com"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={300}
        error={reply && !reply.ok ? reply.message : undefined}
        hint="Its subdomains are blocked too. New links and edits that lead there are refused."
      />
      <Button type="submit" size="lg" disabled={pending} className="mt-4">
        {pending ? "Saving…" : "Block domain"}
      </Button>
      <p role="status" className="mt-3 font-semibold">
        {reply?.ok ? reply.message : null}
      </p>
    </form>
  );
}
