import type { Metadata } from "next";
import { inlineLink, Section, Table, TextPage } from "@/components/text-page";
import { SESSION_DAYS } from "@/lib/sign-in/paths";
import { PENDING_MINUTES } from "@/lib/landing/pending-time";
import { pageMetadata, pages } from "@/lib/pages";
import { site } from "@/lib/site";

export const metadata: Metadata = pageMetadata(pages.privacy);

export default function PrivacyPage() {
  return (
    <TextPage page={pages.privacy}>
      <Section title="When you open a short link">
        <p>
          TapTrail sets no cookies on short links, with one exception. If a link opens a picture and has a password or a
          click limit, a cookie lets you see that picture for 5 minutes after you pass the check. It holds only the time
          it ends and a signature, nothing about you.
        </p>
        <p>For each visit TapTrail stores:</p>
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
          You sign in with your Google account. Google tells TapTrail your name, your email address, whether that address
          is confirmed, the address of your profile picture, and the ID of your Google account. TapTrail stores these. It
          never gets your Google password, asks for nothing else, and does not keep the passes Google sends with them.
        </p>
        <p>
          While you are signed in, a cookie holds a random code that says which session is yours. TapTrail stores that
          code and when it ends, but not your IP address or browser. A second cookie only says that someone is signed in, so
          that public pages show the right buttons. While you are at Google, a short-lived cookie makes sure that nobody
          else can finish your sign-in.
        </p>
        <p>
          You can add passkeys to sign in without Google. Your fingerprint, face or PIN never reaches TapTrail: your device
          checks it. TapTrail stores the public half of the passkey, its ID, the name you give it, when you added it, how often it
          was used if your device counts that, which kind of device or password manager holds it, and whether it is synced. While
          you use a passkey, a cookie connects your browser to that one try for up to 5 minutes. A passkey that you remove is erased.
        </p>
        <p>
          TapTrail also stores your account ID, your links and their settings, and the last time you used them. Link
          passwords are stored as salted hashes, which nobody can read back.
        </p>
        <p>
          Before Google, another service named Clerk handled sign-in. If you had an account then, your account ID, name, email
          address and Google account ID were copied from there. Clerk still has its copy, and gets nothing new.
        </p>
        <p>
          When you make or change a link, TapTrail checks if its address looks like a copy of a well-known site. If you
          confirm such an address, admins get a report about the link.
        </p>
        <p>
          It also asks Google Safe Browsing if the new address is known to be dangerous. TapTrail turns the address into
          codes and sends Google only the first few characters of each, which many addresses share. Google does not get
          the address, your name, your email address or your IP address.
        </p>
        <p>
          TapTrail opens the pages behind your links now and then to see if they still exist. The site then gets a request
          for that address from TapTrail&apos;s server, with nothing about you or your visitors. TapTrail keeps the last
          result and its time with the link. You can turn this off for each link.
        </p>
        <p>
          If you make a bio page, TapTrail stores its name, your pictures, the texts you write, the links you choose and the design, also as a draft. Once you
          publish it, anyone with its address can see all of this, but never your email address. Pictures are stored at
          Cloudinary, and the place and camera details are removed on your device first. If you take the page offline or change
          something, nobody else sees the old version, but TapTrail keeps earlier names, photos and removed links.
        </p>
        <p>
          Opening a bio page is not counted and sets no cookies. A click on one of its links is stored like any other visit to a
          short link, with the label “Bio page”.
        </p>
      </Section>

      <Section title="When you connect an AI assistant">
        <p>
          You can make an API key so that your AI assistant can work with your links. TapTrail shows the key
          once and stores only a one-way hash of it, its last 4 characters, the name you gave it, and when it was made,
          last used and revoked. A revoked key stops working at once, and this record of it is kept. For each key and day,
          TapTrail also counts which tools the assistant used, how often and how long they took, how much text was
          exchanged, how many links were made and which app asked. It does not keep the text itself.
        </p>
        <p>
          Some apps let you sign in instead. TapTrail then asks whether you allow the app, and shows its name, what it may do
          and where it sends you. The app gets no password, email address or name from this, only a pass for your links.
          The pass ends after an hour, and TapTrail does not store it. To stay connected, the app also gets a code to ask for a
          new one, which TapTrail stores only hashed or encrypted. It stores the app’s name, ID and return address, what you
          allowed, and when you connected it, last used it and disconnected it, and counts its use in the same way.
          You can disconnect an app at any time on the Assistants page. This record of it is kept.
        </p>
        <p>
          The assistant can read and change what is in your account, such as your links and their click counts. What it
          reads goes to the company that runs it, and that company’s own privacy policy applies. TapTrail does not
          receive your conversation, only the requests the assistant sends.
        </p>
      </Section>

      <Section title="When you use the API or upload a file">
        <p>
          For a key to the API, TapTrail stores the same as for an assistant’s key, plus what it may do and when it ends, and counts
          its requests and errors for each day. The answer to a request that carries an “Idempotency-Key” is stored with that key,
          so a repeat gets the same answer.
        </p>
        <p>
          When you upload a CSV file, TapTrail stores the name of the file, its rows, and what became of each row, but not the file
          itself. This record stays, like your links.
        </p>
      </Section>

      <Section title="When you work in a team">
        <p>
          TapTrail stores the name of the team, who is in it, in which role and since when, and who made each link. Everyone in a team sees the
          names of the others. Owners also see their email addresses, open invites and a history of who did what.
        </p>
        <p>
          If an owner invites you, TapTrail stores the email address they entered, also when you never accept. Only a hash of the
          invite link is stored. TapTrail sends no email to this address.
        </p>
        <p>
          Nobody in a team sees your own links, your bio page or your connected assistants. When you leave, the links you made stay in the
          team, and so does the record that you were there.
        </p>
      </Section>

      <Section title="What admins can see">
        <p>A few people run TapTrail. To keep it working and to stop harmful links, they can see:</p>
        <ul>
          <li>your email address, when you joined and when you were last active</li>
          <li>all short links, where they lead, who made them and how many clicks they have. This includes links with a password</li>
          <li>totals for the whole site, such as clicks per day and the most common destinations</li>
          <li>
            the name, last 4 characters and dates of your API keys, the name and dates of apps you signed in from, and the
            daily counts of what assistants did with them, but never the keys
          </li>
          <li>all teams, with their members, history and how many links they have</li>
          <li>the names and daily counts of API keys, and how many rows were uploaded, but no keys and no files</li>
          <li>all bio pages, also those that are not published, with their earlier names</li>
            <li>reports about links and bio pages</li>
        </ul>
        <p>
          Admins cannot see IP addresses, visitor codes or link passwords, because the admin pages never show them
          and the first and last are not stored in readable form.
        </p>
        <p>
          Admins can disable a link or a bio page, erase a photo that is illegal or harmful, block an account or a team, give a team another owner, and block destinations. Every such change is logged with the
          admin’s email address, what they changed, and when.
        </p>
      </Section>

      <Section title="When you report a link or page">
        <p>
          TapTrail stores which link or page it is about, your reason and any details you write. It does not store who sent the report.
          Please leave personal information out of the details.
        </p>
      </Section>

      <Section title="Services TapTrail uses">
        <ul>
          <li>Vercel runs the site and handles every request</li>
          <li>Neon stores links and click counts, in Singapore</li>
          <li>Upstash speeds up links and counts requests, in Singapore</li>
          <li>Google confirms who you are when you sign in. It then knows that you use TapTrail</li>
          <li>
            Sentry, in the United States, receives errors and timings so problems can be fixed. TapTrail removes IP
            addresses, cookies, form contents and email addresses before sending them
          </li>
          <li>Cloudflare Turnstile checks that forms are not sent by bots</li>
          <li>Google Safe Browsing checks new addresses, as described above. It gets nothing about people who open links</li>
        </ul>
        <p>These companies process data for TapTrail and may keep their own technical logs. TapTrail shows no ads and sells no data.</p>
      </Section>

      <Section title="Cookies and browser storage">
        <p>
          TapTrail needs each of these to work, so there is nothing to accept or decline. None are for ads or follow you to
          other sites. If you only read the public pages, you get no cookie.
        </p>
        <Table
          caption="What TapTrail saves in your browser"
          head={["What for", "When", "How long"]}
          rows={[
            ["The link you pasted, until you sign in", "When you press “Shorten” on the home page", `Up to ${PENDING_MINUTES} minutes`],
            ["Your session", "When you sign in", `${SESSION_DAYS} days`],
            ["That someone is signed in, for the right buttons", "When you sign in", `${SESSION_DAYS} days`],
            ["Protecting the way to Google and back", "When you continue with Google", "Up to 10 minutes"],
            ["One try with a passkey", "When you use or add a passkey", "Up to 5 minutes"],
            ["Showing a locked picture", "When you pass its check", "5 minutes"],
            ["Which team you are working in", "When you choose a team", "1 year, or until you go back to your own links"],
            ["Light or dark", "When you choose one", "Until you clear it"],
            ["That you closed the cookie note", "When you press “Got it”", "Until you clear it"],
          ]}
        />
        <p>
          A pasted link waits in your browser with its long address and short name. TapTrail stores it only after you have signed in
          and the short link is made. Making the link or closing its window removes the cookie.
        </p>
        <p>
          The last two are kept in your browser’s storage and are not sent to TapTrail. Signing out removes your session and the note
          that someone is signed in.
          Google and the browser check by Cloudflare can set cookies of their own on their own addresses.
        </p>
      </Section>

      <Section title="Your choices">
        <p>
          You can download the clicks of your links as a CSV file and turn a link off at any time.
        </p>
        <p>
          You can delete your account on the Account page. This erases your name, email address, Google account ID, passkeys,
          sessions and app permissions here. Your links stop working, and nobody else can take their names. Teams in which you are alone close. An invite that an owner made for your address stays stored with their team. The links, their click counts
          and the records of your API keys stay stored under an account ID without a name. To have those erased too, or to ask
          a question, open an issue on <a href={`${site.repo}/issues`} className={inlineLink}>GitHub</a>.
          Issues are public, so don’t write your email address there.
        </p>
      </Section>
    </TextPage>
  );
}
