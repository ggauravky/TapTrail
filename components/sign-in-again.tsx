import { GoogleButton } from "@/components/google-sign-in";
import { PasskeyButton } from "@/components/passkey-sign-in";
import { startSignIn } from "@/lib/sign-in/actions";

/** For changes that need a sign-in from the last day. Both ways lead back to the Account page. */
export function SignInAgain({ then, passkey }: { then: string; passkey: boolean }) {
  const next = "/dashboard/account";
  return (
    <div>
      <p role="alert" className="mb-4 text-pretty">
        Your last sign-in was more than a day ago. Sign in again to show that it is you, then {then}.
      </p>
      <form action={startSignIn}>
        <input type="hidden" name="next" value={next} />
        <GoogleButton className="w-full" />
      </form>
      {passkey ? (
        <div className="mt-3">
          <PasskeyButton next={next} className="w-full" />
        </div>
      ) : null}
    </div>
  );
}
