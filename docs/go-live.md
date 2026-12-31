# Put the new sign-in live

This moves the live site from Clerk to Google sign-in through [Better Auth](sign-in.md). Plan one quiet hour. Do the
steps in order, and stop where a step says so. Nothing here deletes anything, at Clerk or in the database.

**Until step 5, visitors see no change.** Step 5 is the switch. Step 6 has the tests and tells you when to roll back.

## 1. Before the day

- [ ] **Google Cloud, OAuth consent screen:** the publishing status is **In production**. In **Testing**, only people you list can sign in.
- [ ] **Google Cloud, Credentials:** `https://usetaptrail.vercel.app/api/auth/callback/google` is an authorised redirect address.
- [ ] **Vercel settings:** they match [the table below](#settings-in-vercel).
- [ ] **People without a Google account:** tell everyone from the list in step 3 who has links which address they must choose at Google.
- [ ] **Your own numbers:** write down how many links your account has and the total clicks of one link. You compare them in step 6.
- [ ] **An API key that works today:** ask an app that uses one to list your links.

On Vercel's free plan you can only roll back to the version that was live just before. So **do not deploy anything else**
between step 5 and the day you are sure.

## 2. Back up, then build without going live

1. In Neon, create a branch from `main` and call it `before-better-auth`. It is a full copy of the data.
2. In Vercel, open the TapTrail project, then the settings for the Production environment, and turn **Auto-assign Custom Production Domains** off.
3. Merge the branch `better-auth` into `main` and push it.
4. Wait for the build. Vercel shows it as **Staged**. The build has added the new tables to the live database. It only adds, so the live version keeps working.
5. Open <https://usetaptrail.vercel.app/sign-in> in a private window. It must still show the **old** sign-in.

> If the new sign-in shows already, the switch has happened by itself. Do steps 3 and 4 at once, then go on with step 6.

If the build fails, nothing is live. Stop and fix it.

## 3. Dry run on the live database

Add the direct (not pooled) connection string of the Neon branch `main` to `.env.local` as `PRODUCTION_DATABASE_URL`. Then:

```powershell
node scripts/import-clerk-users.ts --database PRODUCTION_DATABASE_URL
```

It changes nothing. Compare it with the dry run of 31 December 2026, which ran on a copy of the live data:

| Line | Then |
| --- | --- |
| Accounts at Clerk | 10 |
| To copy (on the first run) | 9 |
| Google accounts to connect (on the first run) | 6 |
| Copied without a Google account | 3: two without links, one with 1 link |
| Not copied | 1: a test account without links |
| In our database, but unknown to Clerk | 0 |

More accounts are normal if people signed up since. **Stop if** someone with links is under "Not copied", if "unknown to
Clerk" is not 0, or if the script says that other tables changed.

The person with 1 link has an address that is not from Google. They can only get back in with a Google account that uses
that same address. Google lets people make one with an address from another provider.

Do not copy the list of people into this file: the repository is public.

## 4. Import

The dry run ends with the exact line to use. It names the database, so you cannot write to the wrong one:

```powershell
node scripts/import-clerk-users.ts --database PRODUCTION_DATABASE_URL --apply --confirm <host from the dry run>
```

Run the dry run once more. It must say `to copy 0`, and the table must show the same numbers before and after.

## 5. Switch

1. In Vercel, open **Deployments**, find the **Staged** one and choose **Promote**. The new sign-in is live within moments, without a new build. Note the time.
2. Run the dry run from step 3 again, for people who signed up at Clerk in the meantime. If `to copy` is not 0, repeat step 4.

Everyone is signed out once. That is expected.

## 6. Test at once, and decide

Start right after the switch. Give parts A and B **15 minutes**.

**A. Links and your old account**

- [ ] An old short link and a printed QR code open the right page.
- [ ] Sign in with the Google account of your **old** address. You land on your dashboard, without going in circles.
- [ ] The number of links and the clicks are the ones you wrote down.
- [ ] Your QR styles, logos and image links are there.
- [ ] `/admin` opens for you. In a private window it answers with a 404.
- [ ] Make a link called `go-live-test`, open it, and see the click arrive.
- [ ] Sign out, and sign in again.

**B. API key**

- [ ] The app that uses a key lists the same links as before, without any change in its settings.
- [ ] It turns `go-live-test` off and on again.

**C. AI sign-in**

- [ ] In a terminal:

  ```powershell
  claude mcp add --transport http --scope user taptrail-signin https://usetaptrail.vercel.app/api/mcp
  ```

  ```powershell
  claude mcp login taptrail-signin
  ```

- [ ] The browser opens, TapTrail asks "Connect … to TapTrail?", and **Allow** leads back to the app.
- [ ] In Claude Code, ask taptrail-signin to list your links and to make one.
- [ ] Under **Assistants**, the app is listed. Disconnect it. Its next request is refused.
- [ ] Remove the test connection:

  ```powershell
  claude mcp remove --scope user taptrail-signin
  ```

### When to roll back

| What you see | What to do |
| --- | --- |
| A short link does not open, or opens the wrong page | **Roll back now** |
| You see links that belong to someone else | **Roll back now** |
| You cannot sign in, or go in circles, also on a second try in a private window | **Roll back now** |
| Your links or clicks are missing after signing in with the right address | **Roll back now** |
| An API key that worked before is refused | **Roll back now** |
| `/admin` opens for someone who is not an admin | **Roll back now** |
| Something in A or B is still unclear after 15 minutes | **Roll back**, then look for the cause without pressure |
| Only part C fails | Stay live. Links, accounts and API keys work, so there is time to fix it. Roll back only if people need it today |
| One person cannot find their links | Stay live. Ask which address they used before, and run the dry run |

Look at Sentry after 1 hour and after 24 hours. Many new errors from "Sign-in server" are a reason to roll back too.

## 7. How to roll back

1. In Vercel, open **Deployments** and choose **Instant Rollback** to the version before. It takes moments and needs no build.
2. Open a short link, and sign in the old way.

- The new tables stay. The old version does not look at them.
- Links, clicks and changes that people made in the meantime stay, because both versions use the same IDs.
- People who signed up for the first time in the new version cannot sign in to the old one. Their links keep working and are theirs again after the next switch.
- Apps that signed in the new way are refused until then. API keys work in both.
- After a rollback Vercel does not put new deployments live by itself. When the fix is ready, do steps 2 to 6 again. The import skips everyone who is there already.

**Only if data were damaged,** which nothing here should cause: do not restore over `main`. Compare it with the branch `before-better-auth` first.

## 8. Afterwards

**On the same day, when A and B pass**

- [ ] Turn **Auto-assign Custom Production Domains** on again, but still deploy nothing until you are sure.
- [ ] Remove `PRODUCTION_DATABASE_URL` from `.env.local`.
- [ ] Turn `go-live-test` off.

**For each AI app you test (part C)**

- [ ] Add its name to `TESTED_APPS` in `lib/keys/connect.ts` and change the list in `tests/landing.test.ts`. Until then the site says "Not tested yet". Note the date in [assistant-sign-in.md](assistant-sign-in.md#what-was-tested).

**After 7 quiet days, when you say that the new sign-in works**

- [ ] Remove the Clerk settings, as in the table below.
- [ ] Remove the branches `before-better-auth` and `migration-test` in Neon, if you want.
- [ ] The Clerk application can stay. Without it and its keys there is no way back to the old version.

## Settings in Vercel

Read on 31 December 2026, names only.

| Setting | For | What to do | When |
| --- | --- | --- | --- |
| `BETTER_AUTH_SECRET` | Production, Preview | **Keep.** Already there. Never change it without reading [the note](sign-in.md#the-secret) | |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Production, Preview | **Keep.** Already there | |
| `NEXT_PUBLIC_APP_URL` | Production, Preview | **Keep.** Production must be exactly `https://usetaptrail.vercel.app`. The sign-in and the AI apps use it as their address | Check before step 2 |
| `CONTACT_EMAIL` | Production | **Add**, optional. People who miss their links see this address after signing in. Without it they see the public GitHub page | Before step 2 |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Production, Preview | **Keep for now.** The new version does not read them. A rollback needs them | **Remove** after 7 quiet days, when you have confirmed the new sign-in |
| `BETTER_AUTH_URL` | Production, Preview | **Remove**, or leave it. TapTrail does not read it: `NEXT_PUBLIC_APP_URL` does that job | Any time after step 6 |
| `CLERK_WEBHOOK_SIGNING_SECRET` | | Was never set in Vercel. Nothing to do | |
| `DATABASE_URL`, `DATABASE_URL_UNPOOLED` | Production, Preview | **Keep.** Preview must point to the Neon branch `dev`, never to `main` | Check before step 2 |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `VISITOR_HASH_SECRET`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `NEXT_PUBLIC_SENTRY_DSN` | Production, Preview | **Keep** | |
| `ADMIN_EMAILS`, `CRON_SECRET`, `SAFE_BROWSING_API_KEY`, `SENTRY_AUTH_TOKEN`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `GOOGLE_SITE_VERIFICATION`, `BING_SITE_VERIFICATION` | Production | **Keep.** The address in `ADMIN_EMAILS` must be the one of your Google account | Check before step 2 |

In `.env.local`, keep `CLERK_SECRET_KEY` as long as the import may run again. Remove it together with the ones in Vercel,
and with it the other names that start with `NEXT_PUBLIC_CLERK_`, and `MIGRATION_TEST_DATABASE_URL`.
