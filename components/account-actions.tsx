"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { GoogleButton } from "@/components/google-sign-in";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { deleteAccount, type DeleteState, signOut, signOutEverywhere, startSignIn } from "@/lib/sign-in/actions";

const WORD = "delete";

function Submit({ children, pendingText, ...props }: React.ComponentProps<typeof Button> & { pendingText: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" {...props} disabled={props.disabled || pending}>
      {pending ? pendingText : children}
    </Button>
  );
}

export function SignOutButtons() {
  return (
    <div className="flex flex-wrap gap-3">
      <form action={signOut}>
        <Submit variant="outline" pendingText="Signing out…">Sign out</Submit>
      </form>
      <form action={signOutEverywhere}>
        <Submit variant="outline" pendingText="Signing out…">Sign out on all devices</Submit>
      </form>
    </div>
  );
}

export function DeleteAccount({ email }: { email: string }) {
  const [state, remove] = useActionState<DeleteState>(deleteAccount, {});
  const [typed, setTyped] = useState("");
  return (
    <Dialog onOpenChange={() => setTyped("")}>
      <DialogTrigger render={<Button variant="danger" />}>Delete account</DialogTrigger>
      <DialogContent
        title="Delete your account?"
        description={
          <>
            All short links and QR codes of <strong className="font-semibold wrap-anywhere">{email}</strong> stop working for
            everyone. This cannot be undone.
          </>
        }
      >
        {state.signInAgain ? (
          <form action={startSignIn}>
            <input type="hidden" name="next" value="/dashboard/account" />
            <p role="alert" className="mb-4 text-pretty">
              Your last sign-in was more than a day ago. Sign in again to show that it is you, then delete the account.
            </p>
            <GoogleButton label="Sign in again" />
          </form>
        ) : (
          <form action={remove}>
            <Label htmlFor="confirm">Type “{WORD}” to confirm</Label>
            <Input
              id="confirm"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              className="mt-2"
            />
            {state.message ? <p role="alert" className="mt-3 text-sm text-destructive">{state.message}</p> : null}
            <Submit
              variant="destructive"
              pendingText="Deleting…"
              disabled={typed.trim().toLowerCase() !== WORD}
              className="mt-5 w-full sm:w-auto"
            >
              Delete account
            </Submit>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
