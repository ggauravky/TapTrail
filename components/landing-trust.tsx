import { Bot, CalendarClock, KeyRound, MousePointerClick, ShieldCheck, X } from "lucide-react";

const saved = [
  ["Time", "14:05"],
  ["Country and region", "India, Karnataka"],
  ["Device", "Phone"],
  ["Browser and system", "Chrome, Android"],
  ["Came from", "instagram.com"],
  ["Copy that was opened", "QR code"],
];
const never = ["IP address", "Name or email", "The exact page someone came from"];

/** `checked` is true when new addresses are compared with Google's list of unsafe ones. */
export function LandingTrust({ checked }: { checked: boolean }) {
  const controls = [
    { Icon: Bot, title: "Bots stay out", text: "Known bots and chat previews are not counted as clicks." },
    { Icon: KeyRound, title: "Password", text: "Visitors enter it before the link opens." },
    { Icon: CalendarClock, title: "End date", text: "The link stops by itself at the time you set." },
    { Icon: MousePointerClick, title: "Click limit", text: "The link stops after as many clicks as you allow." },
    ...(checked
      ? [{ Icon: ShieldCheck, title: "Safe-link check", text: "New addresses are checked against Google’s list of dangerous sites." }]
      : []),
  ];
  return (
    <div className="mt-10 grid gap-12 lg:mt-14 lg:grid-cols-2 lg:gap-16">
      <div className="rounded-2xl border bg-background p-5 sm:p-8">
        <h3 className="text-2xl font-bold tracking-tight">Saved with a click</h3>
        <dl className="mt-4 divide-y border-y">
          {saved.map(([name, value]) => (
            <div key={name} className="flex flex-wrap items-baseline justify-between gap-x-6 pt-3 pb-2.5">
              <dt className="text-muted-foreground">{name}</dt>
              <dd className="font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-pretty text-muted-foreground">
          Two scrambled codes help to count people and spot fake clicks. They change every day, and the one made from the
          network is erased within 7 days.
        </p>
        <h3 className="mt-8 text-2xl font-bold tracking-tight">Never saved</h3>
        <ul className="mt-3 space-y-2">
          {never.map((item) => (
            <li key={item} className="flex gap-2.5">
              <X aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
              {item}
            </li>
          ))}
        </ul>
      </div>
      <ul className="divide-y self-center">
        {controls.map(({ Icon, title, text }) => (
          <li key={title} className="flex gap-5 py-5 first:pt-0 last:pb-0">
            <Icon aria-hidden="true" className="mt-0.5 size-7 shrink-0 text-trail" strokeWidth={1.75} />
            <div>
              <h3 className="text-xl font-bold tracking-tight">{title}</h3>
              <p className="mt-1 max-w-[44ch] text-lg text-pretty text-muted-foreground">{text}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
