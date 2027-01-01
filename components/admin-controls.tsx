"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Field } from "@/components/field";
import { toast } from "@/components/toaster";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import {
  blockDomain,
  deleteLink,
  dismissPageReports,
  dismissReports,
  eraseImage,
  erasePhoto,
  closeUserAccess,
  makeTeamOwner,
  revokeApiToken,
  setLinkBlocked,
  setPageBlocked,
  setPaused,
  setTeamBlocked,
  setUserBlocked,
  signOutUser,
  unblockDomain,
  undeleteLink,
  type Reply,
} from "@/lib/admin/actions";
import { answer } from "@/lib/answer";

function useAction(run: () => Promise<Reply>) {
  const [pending, start] = useTransition();
  const go = (after?: () => void) =>
    start(async () => {
      const reply = await answer(run());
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
      <Button variant="danger" aria-label={`${label}: ${about}`} onClick={() => setOpen(true)}>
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
    <PlainButton label="Enable" about={code} run={() => setLinkBlocked(id, false)} />
  ) : (
    <ConfirmButton
      label="Disable"
      title="Disable this link?"
      about={code}
      text="It stops working at once, for everyone. Its owner sees that TapTrail disabled it and cannot turn it back on. You can enable it later."
      run={() => setLinkBlocked(id, true)}
    />
  );

export const UndeleteLink = ({ id, code }: { id: string; code: string }) => (
  <PlainButton label="Restore" about={code} run={() => undeleteLink(id)} />
);

/** For what cannot be taken back quietly: the admin writes down why. */
function ReasonButton({
  label,
  busy,
  title,
  text,
  about,
  run,
}: {
  label: string;
  busy: string;
  title: string;
  text: string;
  about: string;
  run: (reason: string) => Promise<Reply>;
}) {
  const [open, setOpen] = useState(false);
  // The reason is kept, because React empties a form after its action.
  const [state, action, pending] = useActionState(async (_: { reason: string; error?: string }, data: FormData) => {
    const reason = String(data.get("reason") ?? "");
    const reply = await answer(run(reason));
    if (!reply.ok) return { reason, error: reply.message };
    toast(reply.message);
    setOpen(false);
    return { reason: "" };
  }, { reason: "" });
  return (
    <>
      <Button variant="danger" aria-label={`${label}: ${about}`} onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title={title} description={about}>
          <form action={action} noValidate>
            <p className="mb-5 text-pretty">{text}</p>
            <Field
              name="reason"
              label="Reason"
              maxLength={300}
              autoComplete="off"
              defaultValue={state.reason}
              error={state.error}
              hint="Only admins see it, in the log."
            />
            <div className="mt-6 grid grid-cols-2 gap-2">
              <Button type="button" variant="outline" size="lg" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="destructive" size="lg" disabled={pending}>
                {pending ? busy : label}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export const DeleteLink = ({ id, code }: { id: string; code: string }) => (
  <ReasonButton
    label="Delete"
    busy="Deleting…"
    title="Delete this link?"
    about={code}
    text="It stops working at once and disappears for its owner. Its name stays taken. You can restore it later."
    run={(reason) => deleteLink(id, reason)}
  />
);

export const EraseImage = ({ id, code }: { id: string; code: string }) => (
  <ReasonButton
    label="Erase image"
    busy="Erasing…"
    title="Erase this image for good?"
    about={code}
    text="Only for illegal or harmful pictures. The file is removed from Cloudinary and nobody can bring it back. The link is deleted too, and the log keeps your reason."
    run={(reason) => eraseImage(id, reason)}
  />
);

export const PageSwitch = ({ id, name, blocked }: { id: string; name: string; blocked: boolean }) =>
  blocked ? (
    <PlainButton label="Enable" about={`@${name}`} run={() => setPageBlocked(id, false)} />
  ) : (
    <ConfirmButton
      label="Disable"
      title="Disable this page?"
      about={`@${name}`}
      text="It goes offline at once, and its owner cannot change it or put it back. The links on it go on working by themselves: disable harmful ones too. You can enable the page later."
      run={() => setPageBlocked(id, true)}
    />
  );

export const ErasePhoto = ({ id, name, label = "Erase photo" }: { id: string; name: string; label?: string }) => (
  <ReasonButton
    label={label}
    busy="Erasing…"
    title="Erase this photo for good?"
    about={`@${name}`}
    text="Only for illegal or harmful pictures. The file is removed from Cloudinary and nobody can bring it back. The page stays, and the log keeps your reason."
    run={(reason) => erasePhoto(id, reason)}
  />
);

export const DismissPageReports = ({ pageId, name }: { pageId: string; name: string }) => (
  <PlainButton label="Dismiss" about={`reports for @${name}`} run={() => dismissPageReports(pageId)} />
);

export const UserSwitch = ({ id, email, blocked }: { id: string; email: string; blocked: boolean }) =>
  blocked ? (
    <PlainButton label="Unblock" about={email} run={() => setUserBlocked(id, false)} />
  ) : (
    <ConfirmButton
      label="Block"
      title="Block this user?"
      about={email}
      text="All their links and their bio page stop working at once, and so do their API keys and connected apps. They can still sign in, but only to delete their account. Unblocking brings back every link as it was."
      run={() => setUserBlocked(id, true)}
    />
  );

export const TeamSwitch = ({ id, name, blocked }: { id: string; name: string; blocked: boolean }) =>
  blocked ? (
    <PlainButton label="Unblock" about={name} run={() => setTeamBlocked(id, false)} />
  ) : (
    <ConfirmButton
      label="Block"
      title="Block this team?"
      about={name}
      text="All links and API keys of the team stop working at once. Members can still look at the team, and their own links go on working. Unblocking brings everything back."
      run={() => setTeamBlocked(id, true)}
    />
  );

export const MakeOwner = ({ team, id, email }: { team: string; id: string; email: string }) => (
  <PlainButton label="Make owner" about={email} run={() => makeTeamOwner(team, id)} />
);

export const RevokeToken = ({ id, name }: { id: string; name: string }) => (
  <ConfirmButton label="Revoke" title="Revoke this API key?" about={name} text="Programs that use it lose access at once, and nobody can undo this. Links they made keep working." run={() => revokeApiToken(id)} />
);

export const DismissReports = ({ linkId, code }: { linkId: string; code: string }) => (
  <PlainButton label="Dismiss" about={`reports for ${code}`} run={() => dismissReports(linkId)} />
);

export const UnblockDomain = ({ domain }: { domain: string }) => (
  <PlainButton label="Unblock" about={domain} run={() => unblockDomain(domain)} />
);

export function DomainForm() {
  const [reply, action, pending] = useActionState<Reply | null, FormData>(
    (previous, data) => answer(blockDomain(previous, data)),
    null,
  );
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

export const SignOutUser = ({ id, email }: { id: string; email: string }) => (
  <ConfirmButton
    label="Sign out everywhere"
    title="Sign this person out?"
    about={email}
    text="All their devices are signed out at once. They can sign in again with Google or a passkey. Their links go on working. If someone else was in the account, turn off keys, apps and passkeys too."
    run={() => signOutUser(id)}
  />
);

export const CloseUserAccess = ({ id, email }: { id: string; email: string }) => (
  <ConfirmButton
    label="Turn off keys, apps and passkeys"
    title="Turn off all keys, apps and passkeys?"
    about={email}
    text="Every API key and connected AI app of this person stops at once, and their passkeys are erased. None of these can be turned on again, but the person can sign in with Google and make new ones."
    run={() => closeUserAccess(id)}
  />
);

export const PauseSwitch = ({ name, title, text, paused }: { name: string; title: string; text: string; paused: boolean }) =>
  paused ? (
    <PlainButton label="Open again" about={title} run={() => setPaused(name, false)} />
  ) : (
    <ConfirmButton label="Pause" title="Pause this for everyone?" about={title} text={`${text} It stays like this until you open it again.`} run={() => setPaused(name, true)} />
  );
