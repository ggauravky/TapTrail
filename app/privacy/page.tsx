import type { Metadata } from "next";
import { LandingHeader } from "@/components/site-header";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What TapTrail stores, who can see it, and what it never keeps.",
};

const inline = "font-semibold underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/60 rounded-sm";

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="mt-10 [&_li]:mt-2 [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:marker:text-muted-foreground">
    <h2 className="text-2xl font-bold tracking-tight">{title}</h2>
    {children}
  </section>
);

export default function PrivacyPage() {
  return (
    <>
      <LandingHeader />
      <main id="main" className="mx-auto w-full max-w-[70ch] flex-1 px-4 py-8 text-lg text-pretty sm:py-12">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Privacy</h1>
        <p className="mt-2 text-muted-foreground">Last changed on December 26, 2026</p>

        <Section title="When you open a short link">
          <p>TapTrail sets no cookies on short links. For each visit it stores:</p>
          <ul>
            <li>the time, and whether it was a person, a bot or a link preview</li>
            <li>the country and an approximate state or region, the kind of device, the names of the browser and operating system, and the site you came from</li>
            <li>the label of the copy you opened, such as “QR code”</li>
            <li>a random number for the visit, so it is counted only once. It says nothing about you</li>
            <li>
              for up to 7 days, a code made from your IP address. Once a day, a check looks for clicks that a program may
              have made and marks them. The code is then no longer needed and is erased
            </li>
          </ul>
          <p>
            The country and region come from your IP address. TapTrail does not look up your city or exact position.
          </p>
          <p>
            Your IP address is never stored in the database. To count visitors, TapTrail turns the IP address and
            browser name into a code that cannot be turned back. This code and the one above are different for every
            link and every day, so they cannot follow you around. To stop abuse, similar codes are kept for a short time to count requests.
          </p>
        </Section>

        <Section title="When you have an account">
          <p>
            Clerk handles sign-in and keeps your email address, your name if you gave one, and your sign-in details.
            TapTrail stores your account ID, your links and their settings, and the last time you used them. Link
            passwords are stored as salted hashes, which nobody can read back.
          </p>
          <p>
            When you make or change a link, TapTrail checks if its address looks like a copy of a well-known site. If you
            confirm such an address, admins get a report about the link.
          </p>
        </Section>

        <Section title="What admins can see">
          <p>A few people run TapTrail. To keep it working and to stop harmful links, they can see:</p>
          <ul>
            <li>your email address, when you joined and when you were last active</li>
            <li>all short links, where they lead, who made them and how many clicks they have. This includes links with a password</li>
            <li>totals for the whole site, such as clicks per day and the most common destinations</li>
            <li>reports about links</li>
          </ul>
          <p>
            Admins cannot see IP addresses, visitor codes or link passwords, because the admin pages never show them
            and the first and last are not stored in readable form.
          </p>
          <p>
            Admins can disable a link, block an account and block destinations. Every such change is logged with the
            admin’s email address, what they changed, and when.
          </p>
        </Section>

        <Section title="When you report a link">
          <p>
            TapTrail stores the link, your reason and any details you write. It does not store who sent the report.
            Please leave personal information out of the details.
          </p>
        </Section>

        <Section title="Services TapTrail uses">
          <ul>
            <li>Vercel runs the site and handles every request</li>
            <li>Neon stores links and click counts, in Singapore</li>
            <li>Upstash speeds up links and counts requests, in Singapore</li>
            <li>Clerk handles accounts</li>
            <li>
              Sentry, in the United States, receives errors and timings so problems can be fixed. TapTrail removes IP
              addresses, cookies, form contents and email addresses before sending them
            </li>
            <li>Cloudflare Turnstile checks that forms are not sent by bots</li>
          </ul>
          <p>These companies process data for TapTrail and may keep their own technical logs. TapTrail shows no ads and sells no data.</p>
        </Section>

        <Section title="Your choices">
          <p>
            You can download the clicks of your links as a CSV file and turn a link off at any time. To have your account and links
            deleted, or to ask a question, open an issue on <a href={`${site.repo}/issues`} className={inline}>GitHub</a>.
            Issues are public, so don’t write your email address there.
          </p>
        </Section>
      </main>
    </>
  );
}
