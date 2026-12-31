"use client";

import { startRegistration } from "@simplewebauthn/browser";
import { KeyRound } from "lucide-react";
import { useState, useTransition } from "react";
import { LocalDate } from "@/components/local-time";
import { SignInAgain } from "@/components/sign-in-again";
import { toast } from "@/components/toaster";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { answer } from "@/lib/answer";
import { removePasskey, renamePasskey, savePasskey, startPasskey } from "@/lib/sign-in/passkey-actions";
import { PASSKEY_NAME_MAX, PASSKEYS_MAX, passkeyProblems, type PasskeyProblem, stopped } from "@/lib/sign-in/passkeys";

export type PasskeyItem = { id: string; name: string; added: string | null };

type Reply = { ok: true } | { problem: PasskeyProblem } | { message: string };
type Open = { what: "rename" | "remove" | "again"; item: PasskeyItem | null };

const AGAIN = { rename: "rename the passkey", remove: "remove the passkey", again: "add a passkey" };

export function Passkeys({ passkeys }: { passkeys: PasskeyItem[] }) {
  const [adding, start] = useTransition();
  const [open, setOpen] = useState<Open | null>(null);

  const failed = (problem: PasskeyProblem) => {
    if (problem === "again") setOpen({ what: "again", item: null });
    else toast(passkeyProblems[problem], "error");
  };

  const add = () =>
    start(async () => {
      const started = await answer(startPasskey());
      if ("message" in started) return void toast(started.message, "error");
      if ("problem" in started) return failed(started.problem);
      let given;
      try {
        given = await startRegistration({ optionsJSON: started.options });
      } catch (error) {
        return void toast(stopped(error) ?? "No passkey was added.", "error");
      }
      const saved = await answer(savePasskey(given));
      if ("message" in saved) return void toast(saved.message, "error");
      if ("problem" in saved) return failed(saved.problem);
      toast("Passkey added.");
      // A name such as "Google Password Manager" is a good start. People with two of them can tell them apart now.
      setOpen({ what: "rename", item: { ...saved, added: null } });
    });

  return (
    <>
      {passkeys.length > 0 ? (
        <ul className="mb-4 divide-y rounded-xl border">
          {passkeys.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
              <KeyRound aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1 basis-40">
                <p className="font-medium wrap-anywhere">{item.name}</p>
                {item.added ? (
                  <p className="text-sm text-muted-foreground">
                    Added <LocalDate iso={item.added} />
                  </p>
                ) : null}
              </div>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setOpen({ what: "rename", item })} aria-label={`Rename ${item.name}`}>
                  Rename
                </Button>
                <Button variant="danger" onClick={() => setOpen({ what: "remove", item })} aria-label={`Remove ${item.name}`}>
                  Remove
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {passkeys.length < PASSKEYS_MAX ? (
        <Button variant="outline" onClick={add} disabled={adding}>
          {adding ? "Waiting for your device…" : "Add a passkey"}
        </Button>
      ) : (
        <p className="text-sm text-muted-foreground">{passkeyProblems.full}</p>
      )}
      <Dialog open={open !== null} onOpenChange={(next) => (next ? undefined : setOpen(null))}>
        {open ? <Change key={`${open.what}${open.item?.id}`} open={open} hasPasskeys={passkeys.length > 0} close={() => setOpen(null)} /> : null}
      </Dialog>
    </>
  );
}

const titles = { rename: "Name this passkey", remove: "Remove this passkey?", again: "Sign in again" };

function Change({ open: { what, item }, hasPasskeys, close }: { open: Open; hasPasskeys: boolean; close: () => void }) {
  const [pending, start] = useTransition();
  const [name, setName] = useState(item?.name ?? "");
  const [again, setAgain] = useState(what === "again");
  const [problem, setProblem] = useState<string | null>(null);

  const run = (work: Promise<Reply>, done: string) =>
    start(async () => {
      const reply = await answer(work);
      if ("message" in reply) return setProblem(reply.message);
      if ("problem" in reply) return reply.problem === "again" ? setAgain(true) : setProblem(passkeyProblems[reply.problem]);
      toast(done);
      close();
    });

  if (again || !item) {
    return (
      <DialogContent title={titles.again}>
        <SignInAgain then={AGAIN[what]} passkey={hasPasskeys} />
      </DialogContent>
    );
  }
  const alert = problem ? <p role="alert" className="mt-3 text-sm text-destructive">{problem}</p> : null;
  if (what === "remove") {
    return (
      <DialogContent title={titles.remove} description={<span className="wrap-anywhere">{item.name}</span>}>
        <p className="text-pretty">
          It can no longer sign in to TapTrail, and we erase it here. You can still sign in with Google. Your device may go on
          offering it until you delete it there too.
        </p>
        {alert}
        <Button variant="destructive" disabled={pending} onClick={() => run(removePasskey(item.id), "Passkey removed.")} className="mt-5 w-full sm:w-auto">
          {pending ? "Removing…" : "Remove passkey"}
        </Button>
      </DialogContent>
    );
  }
  return (
    <DialogContent title={titles.rename} description="So you know later which device or password manager has it.">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          run(renamePasskey(item.id, name), "Name saved.");
        }}
      >
        <Label htmlFor="passkey-name">Name</Label>
        <Input
          id="passkey-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={PASSKEY_NAME_MAX}
          autoComplete="off"
          aria-invalid={problem ? true : undefined}
          className="mt-2"
        />
        {alert}
        <Button type="submit" disabled={pending || name.trim() === ""} className="mt-5 w-full sm:w-auto">
          {pending ? "Saving…" : "Save name"}
        </Button>
      </form>
    </DialogContent>
  );
}
