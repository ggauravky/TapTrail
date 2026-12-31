import { AsyncLocalStorage } from "node:async_hooks";
import type { AuthContext, BetterAuthOptions, DBAdapter } from "better-auth";
import { Prisma } from "@/lib/generated/prisma/client";

const alreadyThere = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

/**
 * The first sign-in of a person may arrive twice at the same moment, from two tabs or a
 * double click. Better Auth looks for the account, finds none in either, and makes it in
 * both. The database lets one through, and the other tab would show an error. Here the
 * later one takes the account that the first one made. It has to belong to the same Google
 * account, which Google confirmed in this request too. An email address alone is not enough.
 */
export function signUpOnce<Options extends BetterAuthOptions>(
  adapter: Pick<DBAdapter<Options>, "transaction">,
  store: AuthContext["internalAdapter"],
): void {
  const { createUser, createAccount, linkAccount } = store;
  const transaction = adapter.transaction;
  const tooLate = new WeakSet<object>();
  const secondTry = new AsyncLocalStorage<true>();

  // Someone new. A refused insert ends the whole transaction, so it runs once more, and then finds the account.
  adapter.transaction = async (run) => {
    try {
      return await transaction(run);
    } catch (error) {
      if (!(error instanceof Error) || !tooLate.has(error)) throw error;
      return secondTry.run(true, () => transaction(run));
    }
  };
  store.createUser = async <Fields extends Record<string, unknown>>(user: Parameters<typeof createUser<Fields>>[0], source: Parameters<typeof createUser>[1]) => {
    const google = source?.oauth?.profile?.sub;
    if (secondTry.getStore() && typeof google === "string") {
      const made = await store.findAccountOwnerByKey({ providerId: "google", accountId: google });
      if (made?.kind === "owned") return made.user as Awaited<ReturnType<typeof createUser<Fields>>>;
    }
    try {
      return await createUser<Fields>(user, source);
    } catch (error) {
      if (error instanceof Error && alreadyThere(error)) tooLate.add(error);
      throw error;
    }
  };
  store.createAccount = async <Fields extends Record<string, unknown>>(account: Parameters<typeof createAccount<Fields>>[0]) => {
    const made = secondTry.getStore() ? await store.findAccountOwnerByKey(account) : null;
    if (made?.kind !== "owned" || made.user.id !== account.userId) return createAccount<Fields>(account);
    return made.account as Awaited<ReturnType<typeof createAccount<Fields>>>;
  };

  // Someone from before, whose Google account is connected the first time.
  store.linkAccount = async (account) => {
    try {
      return await linkAccount(account);
    } catch (error) {
      const made = alreadyThere(error) ? await store.findAccountOwnerByKey(account) : null;
      if (made?.kind !== "owned" || made.user.id !== account.userId) throw error;
      return made.account;
    }
  };
}
