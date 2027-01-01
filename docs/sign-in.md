# Accounts and sign-in

People sign up with Google, and sign in with Google or a passkey they added before. There is nothing else. [Better Auth](https://www.better-auth.com) does the work
inside the app and keeps its records in our own Postgres database. There is no code of ours for passwords, sessions or
tokens. AI apps that sign in use the same system: see [assistant-sign-in.md](assistant-sign-in.md).

| Part | Place |
| --- | --- |
| Settings of Better Auth | `lib/identity.ts` |
| Who is signed in | `lib/auth.ts`: `requireUserId()` next to every read or write of a person's data |
| Who is an admin | `lib/admin/access.ts` |
| Starting, ending and deleting | `lib/sign-in/actions.ts` |
| Passkeys | `lib/sign-in/passkey-actions.ts` |
| The page for blocked people | `app/sign-in/blocked/page.tsx` |
| Where people may be sent afterwards | `lib/sign-in/paths.ts` |
| Tables | `AuthUser`, `AuthAccount`, `AuthSession`, `AuthVerification`, `AuthPasskey`, `AuthKey` and the ones that start with `Oauth` |

## Set up Google

1. In [Google Cloud](https://console.cloud.google.com), open **Google Auth Platform** and fill in the consent screen. Only the basic permissions are needed: email and profile.
2. Create a client of the type **Web application**. Add these redirect addresses:
   - `http://localhost:3000/api/auth/callback/google`
   - `https://<your address>/api/auth/callback/google`
3. Put its ID and secret into `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, in `.env.local` and in Vercel.
4. Set the publishing status to **In production**. In **Testing**, only people you list can sign in.

Previews on Vercel have changing addresses, which Google does not accept. Signing in there does not work.

## The secret

`BETTER_AUTH_SECRET` signs cookies and encrypts the key in `AuthKey`, which signs the tokens of AI apps.

- Use a different one for the live site and for your computer.
- Two places that share a database need the **same** secret. Otherwise one of them cannot read the key, and AI apps get an error when they connect.
- If you change it, everyone is signed out, and AI apps cannot connect until the row in `AuthKey` is gone. Better Auth then makes a new key. Plan this, and do it only if the secret may have leaked.

## Rules to keep

- **An email address must be verified.** An account from before Google sign-in is connected to a Google account only if both Google and our record say so. Do not add `trustedProviders` to the settings: it skips half of that check.
- **Accounts are never joined by themselves.** Someone with an unknown address gets a new, empty account. The empty dashboard shows which address they used and how to ask for help.
- **A session lasts a fixed time** and is looked up in the database, so signing out counts at once.
- **Short links and public pages never ask who is signed in.** A cookie without any rights, `taptrail_signed_in`, only chooses the buttons.
- **Blocked people may sign in, and nothing more.** `User` holds the block, not Better Auth. `currentUser()` and `requireUser()` treat them as nobody, so every page, action and download refuses them without a check of its own. Only `visitor()` sees them: use it for leaving and deleting the account, never for anything else.
- **Their API keys and apps stop too.** `lib/mcp/gate.ts` refuses every request, and `customAccessTokenClaims` in `lib/identity.ts` refuses new tokens. After unblocking, both work as before.

## Passkeys

The official plugin, `@better-auth/passkey`, does all checks. TapTrail keeps only the public half of a key.

- **No address of the plugin is open.** The pages call server actions. Do not add its routes under `app/api/auth`: its own rename and remove do not ask for a recent sign-in, and ours do.
- **A passkey never makes an account.** Adding one needs a session, and only Google starts the first one.
- **Every change needs a sign-in from the last day**, and a fingerprint, a face or a PIN is always asked for.
- **A passkey belongs to one host.** It comes from `NEXT_PUBLIC_APP_URL`: `usetaptrail.vercel.app` live, `localhost` on your computer. After a move to another domain, old passkeys stop working. People then sign in with Google and add a new one. Passkeys do not work on previews.
- **Removed means erased**, on purpose the one exception to keeping everything.
- **When someone else was in an account**, signing it out is not enough, because they could have added a passkey. "Turn off keys, apps and passkeys" in the admin panel removes those as well.

## Deleting an account

Only possible within a day of signing in. `stopAccount()` first closes every link and marks the row in `User`. Then Better
Auth erases the person, their Google account, passkeys, sessions and app permissions. Links, clicks and key records stay, and nobody
can take over the names. The same person can sign up again and gets a new, empty account.

## Many people at once

- **There is no queue of our own, on purpose.** Signing in takes a few short queries, and each person waits in their browser for
  the answer. In a rush, requests wait up to 15 seconds for a free database connection (`lib/db.ts`). `DATABASE_URL` has to be
  Neon's **pooled** address, the one with `-pooler`, because every server opens connections of its own.
- **The same first sign-in twice makes one account.** The database allows each email address and each Google account once. The
  later request takes the account that the first one made, only for the same Google account (`lib/sign-in/once.ts`).
- **An answer from Google works once.** A reload or the back button takes people who are signed in to their dashboard.
- **Limits are per network**, and a whole school can share one: 300 starts in 10 minutes, and 300 returns from Google in
- **A link pasted on the landing page** waits in the cookie `pending_link` for up to 30 minutes, because its address may be private and must not get into a URL or a log. Nothing in it is trusted: `makeLink()` checks it again after signing in. 300 in 10 minutes for each network.
  10 seconds for each server. Raise `signIn` in `lib/security/rate-limit.ts` for a larger event.

`tests/sign-in-load.dbtest.ts` signs up 100 people at once, signs them in again, and repeats first sign-ins in 6 tabs.

## When signing in fails

The page only says that it did not work. The reason is in the logs of Vercel, on `/api/auth/callback/google`:

- `invalid_client`: `GOOGLE_CLIENT_SECRET` is wrong. Correct it in Vercel and **make a new build**. A build keeps the values
  it was made with.
- `invalid_grant`: the answer from Google was used before or is too old. Normal now and then.
