import { AccountMenu } from "@/components/account-menu";
import { currentUser } from "@/lib/auth";

/** In a Suspense boundary with AccountSpace, which is as big, so the header does not move. */
export async function Account() {
  const user = await currentUser();
  return user ? <AccountMenu name={user.name} email={user.email} /> : <AccountSpace />;
}

export const AccountSpace = () => <span className="size-11 shrink-0" />;
