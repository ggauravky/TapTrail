# Move to your own domain

Nothing here is done yet. Until you finish step 4, TapTrail keeps running on `usetaptrail.vercel.app` as before. The steps use `example.com` for your domain: write your own instead.

You do not need this for sign-in: it works on `usetaptrail.vercel.app` too. A domain of your own makes shorter links and looks more trustworthy.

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
| Accounts | Stay as they are, with all their links |
| AI apps that signed in | Have to be connected again. API keys keep working |

Never remove `usetaptrail.vercel.app` from the Vercel project or rename the project. That would break every old link and printed code.

## Where the address is used

| Place | What it is for |
| --- | --- |
| `NEXT_PUBLIC_APP_URL` in Vercel | Canonical addresses, the sitemap, robots.txt, short links, QR codes, share cards, the browser check of forms, and spotting links to TapTrail itself |
| `lib/links/own-hosts.ts` | The list of former addresses. `usetaptrail.vercel.app` is in it already |
| Cloudflare Turnstile | The hostnames the widget may run on |
| Google Search Console, Bing Webmaster Tools | One property for each address |
| Google Cloud | The redirect address for Google sign-in |
| `README.md`, the About box on GitHub | Links to the live site |

`.env.local` keeps `http://localhost:3000`.

## Steps

Do steps 1 to 3 whenever you like: visitors see no change. Do step 4 at a quiet hour.

### 1. Add the domain to Vercel

1. In the Vercel project, open **Settings > Domains** and add `example.com`. If Vercel offers to add `www` too, let `www` redirect to the short one.
2. At your domain provider, create the DNS records that Vercel shows you. Wait for **Valid Configuration**.
3. Leave `usetaptrail.vercel.app` in the list, without a redirect.
4. Open an old short link once with `usetaptrail.vercel.app` and once with your domain. Both must work.

### 2. Allow the domain in Turnstile

In the Cloudflare dashboard, open **Turnstile**, choose the TapTrail widget, and add `example.com` to its hostnames. Keep the old one.

### 3. Allow the domain at Google

In [Google Cloud](https://console.cloud.google.com), open the web client of TapTrail and add the redirect address `https://example.com/api/auth/callback/google`. Keep the old one. Add `example.com` to the authorised domains of the consent screen, and check that the publishing status is **In production**.

### 4. Switch

1. In Vercel, open **Settings > Environment Variables** and change `NEXT_PUBLIC_APP_URL` to `https://example.com` for **Production only**, without a slash at the end.
2. Redeploy the newest production deployment. The value is built into the pages, so it only counts after a new build.

### 5. Check

- An old short link and a printed QR code still open.
- `https://usetaptrail.vercel.app/dashboard` leads to the new domain.
- Sign in. Your links are there.
- Connect an AI app again, and check that an app with an API key still works.
- Make a link. It shows the new domain, and its QR code opens.
- Turn a link off and on again.
- `/admin` opens for you. `ADMIN_EMAILS` goes by address, so it needs no change.
- Sentry shows no new errors.

Then change the live address in `README.md` and in the About box on GitHub.

### 6. Tell the search engines

Do this on the day of the switch, once step 5 is fine.

**Before step 4**, prove to Google that the old address is yours in a way that survives the move. The code in the page does not: the old home page now leads away. In Search Console, open the property `https://usetaptrail.vercel.app/`, then **Settings > Ownership verification > HTML file**, put the file in `public/` and deploy. Leave it there for good. Such files are still answered at the old address.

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

Put the old value back and redeploy. Links made in the meantime keep working on both addresses.
