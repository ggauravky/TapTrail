# Add Cloudflare Access later

Not set up yet. Cloudflare Access puts a second login in front of `/admin`, before a request reaches the app. It needs a domain of your own: nobody can put Cloudflare in front of `usetaptrail.vercel.app`.

The checks in `requireAdmin()` stay as they are. Access comes on top of them.

## 1. Put your domain on Cloudflare and Vercel

1. Add the domain to Cloudflare, and point its name servers there.
2. Add the domain to the Vercel project, and create the DNS record that Vercel shows you. Leave it on **DNS only** until Vercel says the domain is valid.
3. Set `NEXT_PUBLIC_APP_URL` in Vercel to the new address and deploy again. New links and QR codes then use it. Add the new hostname to the Turnstile widget and to Clerk.
4. In Cloudflare, set **SSL/TLS** to **Full (strict)**. The Flexible mode causes an endless redirect with Vercel.
5. Switch the DNS record to **Proxied**.

Keep `usetaptrail.vercel.app` working for short links. Printed QR codes and shared links use it.

Read [Vercel's page about proxies](https://vercel.com/docs/security/reverse-proxy) before step 5. Vercel advises against a proxy in general. The app counts visitors and limits requests by the address in `x-real-ip`, and takes the country from `x-vercel-ip-country`. After step 5, open a short link from two networks and check that they count as two visitors with the right country. If they don't, everyone shares the addresses of Cloudflare: switch the record back to **DNS only**. Don't trust `CF-Connecting-IP` in the app unless the request is proven to come from Cloudflare, because anyone can send that header to `vercel.app`.

## 2. Create the Access application

1. In the Cloudflare dashboard, open **Zero Trust > Access controls > Applications** and add a self-hosted application.
2. Protect both `your-domain/admin` and `your-domain/admin/*`.
3. Add an **Allow** policy with the email addresses of the admins. Everyone else is refused.
4. Copy the **Application Audience (AUD) tag**, and note your team domain, `https://your-team.cloudflareaccess.com`.

## 3. Close the way around it

Access only guards your domain. The same app still answers at `usetaptrail.vercel.app`, at every preview address, and to anyone who sends requests there directly. So the app itself must check that a request passed Access. Checking the hostname is not enough.

Access adds a signed token to each request, in the `Cf-Access-Jwt-Assertion` header. Verify it on the server:

1. Run `npm install jose`.
2. Add `CF_ACCESS_TEAM_DOMAIN` and `CF_ACCESS_AUD` to `lib/env.ts`, `.env.example` and Vercel.
3. Add `lib/admin/cloudflare.ts`:

   ```ts
   import "server-only";
   import { createRemoteJWKSet, jwtVerify } from "jose";
   import { env } from "@/lib/env";

   let keys: ReturnType<typeof createRemoteJWKSet> | undefined;

   /** The address that Cloudflare Access signed in, or null if the request went around it. */
   export async function accessEmail(headers: Headers): Promise<string | null> {
     const { CF_ACCESS_TEAM_DOMAIN: team, CF_ACCESS_AUD: audience } = env();
     const token = headers.get("cf-access-jwt-assertion");
     if (!token || !team || !audience) return null;
     keys ??= createRemoteJWKSet(new URL("/cdn-cgi/access/certs", team));
     try {
       const { payload } = await jwtVerify(token, keys, { issuer: team, audience });
       return typeof payload.email === "string" ? payload.email.toLowerCase() : null;
     } catch {
       return null;
     }
   }
   ```

4. In `requireAdmin()` in `lib/admin/access.ts`, call `notFound()` unless `accessEmail(await headers())` equals the admin's Clerk address. In production this must fail closed: if the two variables are missing, nobody gets in.
5. Do the same in `proxy.ts`, so the answer is a real 404.

The check has to be in `requireAdmin()`, not only in `proxy.ts`. Server actions can be sent to any address of the app, also to ones outside `/admin`, and every admin action calls `requireAdmin()` first.

## 4. Test it

- `https://your-domain/admin` asks for the Access login, then opens the panel.
- `https://usetaptrail.vercel.app/admin` answers 404, even when you are signed in as an admin.
- The same address with a made-up `Cf-Access-Jwt-Assertion` header answers 404.
- An old short link on `usetaptrail.vercel.app` still opens.

Sources: [Validate Access tokens](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/), [Application paths](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/app-paths/), [Reverse proxies and Vercel](https://vercel.com/docs/security/reverse-proxy).
