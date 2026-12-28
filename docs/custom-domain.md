# Move to your own domain

Nothing here is done yet. Until you finish step 6, TapTrail keeps running on `usetaptrail.vercel.app` as before. The steps use `example.com` for your domain: write your own instead.

**Why this matters:** the live site still uses a Clerk *development* instance. Clerk limits those to [100 users by default](https://clerk.com/docs/guides/development/migrating/overview), and does not mean them for real visitors. A production instance needs a [domain you own](https://clerk.com/docs/guides/development/deployment/production). A `vercel.app` address does not work for it.

## What happens to people and links

| What | Result |
| --- | --- |
| Short links that are already shared | Keep working at `usetaptrail.vercel.app`. They are never sent through the new domain first |
| Printed QR codes | Keep working, for the same reason |
| New short links and QR codes | Use the new domain. The dashboard shows old links with the new domain too. Both addresses open the same link |
| Clicks and totals | Stay as they are, and both addresses count together |
| Search results | Old pages pass on to the new domain with a lasting redirect. Expect ups and downs for some weeks |
| Other pages at the old address | Lead to the same page on the new domain, because sign-in only works there |
| Everyone who is signed in | Is signed out once |
| **Accounts** | **Do not move by themselves.** A Clerk production instance starts empty, and gives every imported person a new ID. Without step 5, people sign in to an empty dashboard |

Never remove `usetaptrail.vercel.app` from the Vercel project or rename the project. That would break every old link and printed code.

## Where the address is used

| Place | What it is for |
| --- | --- |
| `NEXT_PUBLIC_APP_URL` in Vercel | Canonical addresses, the sitemap, robots.txt, short links, QR codes, share cards, the browser check of forms, and spotting links to TapTrail itself |
| `lib/links/own-hosts.ts` | The list of former addresses. `usetaptrail.vercel.app` is in it already |
| Clerk | Domain, keys, Google sign-in and webhook |
| Cloudflare Turnstile | The hostnames the widget may run on |
| Google Search Console, Bing Webmaster Tools | One property for each address |
| Google Cloud | The redirect address for Google sign-in |
| `README.md`, the About box on GitHub | Links to the live site |

`.env.local` keeps `http://localhost:3000` and the development keys.

## Steps

Do steps 1 to 4 whenever you like: visitors see no change. Do steps 5 and 6 together, at a quiet hour.

### 1. Add the domain to Vercel

1. In the Vercel project, open **Settings > Domains** and add `example.com`. If Vercel offers to add `www` too, let `www` redirect to the short one.
2. At your domain provider, create the DNS records that Vercel shows you. Wait for **Valid Configuration**.
3. Leave `usetaptrail.vercel.app` in the list, without a redirect.
4. Open an old short link once with `usetaptrail.vercel.app` and once with your domain. Both must work.

### 2. Allow the domain in Turnstile

In the Cloudflare dashboard, open **Turnstile**, choose the TapTrail widget, and add `example.com` to its hostnames. Keep the old one.

### 3. Create the Clerk production instance

1. In the [Clerk dashboard](https://dashboard.clerk.com), open TapTrail, click **Development** at the top and choose **Create production instance**. Clone the development settings, and enter `example.com`.
2. Open **Domains** and create the DNS records it lists. They can take up to 48 hours. Then deploy the certificates. If your DNS is on Cloudflare, leave these records on **DNS only**.
3. Google sign-in, integrations and paths are not copied. Compare every page of the settings with the development instance.

### 4. Set up Google sign-in

Development uses Google keys shared by Clerk. Production needs your own. Follow [Clerk's guide for Google](https://clerk.com/docs/guides/configure/auth-strategies/social-connections/google), and at the end set the publishing status in Google Cloud to **In production**. In **Testing**, only people you list can sign in.

### 5. Copy the accounts

1. Do not delete anyone in the development instance. That would turn off their links.
2. Copy the people with [Clerk's guide](https://clerk.com/docs/guides/development/migrating/clerk-to-clerk). Import the CSV file from the Clerk dashboard if passwords should keep working: the export with the command line leaves them out. Each person's old ID becomes their `external_id`.
3. For each person who has links, note the old ID and the new ID.
4. In the Neon SQL editor, on the production branch, prepare one line for each person. Their links and clicks follow by themselves:

   ```sql
   UPDATE "User" SET "id" = 'user_NEW' WHERE "id" = 'user_OLD';
   ```

   Run the lines right after step 6. If Neon says the new ID exists already, that person signed in too early. Stop and look at that row before you change anything.

### 6. Switch

1. In Vercel, open **Settings > Environment Variables** and change these for **Production only**. Write down where the old values are, so you can go back.

   | Name | New value |
   | --- | --- |
   | `NEXT_PUBLIC_APP_URL` | `https://example.com`, without a slash at the end |
   | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | starts with `pk_live_` |
   | `CLERK_SECRET_KEY` | starts with `sk_live_` |
   | `CLERK_WEBHOOK_SIGNING_SECRET` | from a new webhook in the production instance, for `https://example.com/api/webhooks/clerk` and the event `user.deleted` |

2. Redeploy the newest production deployment. The first two values are built into the pages, so they only count after a new build.
3. Run the lines from step 5.
4. Remove the old webhook from the development instance.

### 7. Check

- An old short link and a printed QR code still open.
- `https://usetaptrail.vercel.app/dashboard` leads to the new domain.
- Sign in with an email address and with Google. Your links are there.
- Make a link. It shows the new domain, and its QR code opens.
- Turn a link off and on again.
- `/admin` opens for you. `ADMIN_EMAILS` goes by address, so it needs no change.
- Sentry shows no new errors.

Then change the live address in `README.md` and in the About box on GitHub.

### 8. Tell the search engines

Do this on the day of the switch, once step 7 is fine.

**Before step 6**, prove to Google that the old address is yours in a way that survives the move. The code in the page does not: the old home page now leads away. In Search Console, open the property `https://usetaptrail.vercel.app/`, then **Settings > Ownership verification > HTML file**, put the file in `public/` and deploy. Leave it there for good. Such files are still answered at the old address.

1. In [Search Console](https://search.google.com/search-console), add `example.com` as a **Domain** property. It is proved with a DNS record, so it needs no new build.
2. Submit `https://example.com/sitemap.xml` there.
3. Check that an old page answers with `308` and leads to the same page on the new domain:

   ```
   curl -I https://usetaptrail.vercel.app/privacy
   ```

4. In the **old** property, open **Settings > Change of address** and choose the new one. Google asks you to keep the redirects [for at least 1 year](https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes). Here they stay forever, because the old address is never removed.
5. In [Bing Webmaster Tools](https://www.bing.com/webmasters), add the new address and import it from Search Console, then submit the same sitemap.
6. Look at **Pages** in both Search Console properties once a week. The old one should go down while the new one goes up.

Short links do not move and are not in search results at either address. Browsers forget the lasting redirect after an hour, so going back stays possible. Search engines need longer: do not switch back and forth.

### Go back

Put the old four values back, redeploy, and run the lines from step 5 with the two IDs swapped. Links made in the meantime keep working on both addresses.
