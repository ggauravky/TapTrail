import { X } from "lucide-react";

const saved = [
  ["Time", "14:05"],
  ["Country and region", "India, Karnataka"],
  ["Device", "Phone"],
  ["Browser and system", "Chrome, Android"],
  ["Came from", "instagram.com"],
  ["Copy that was opened", "QR code"],
];
const never = ["IP address", "Name or email", "The exact page someone came from"];

export function LandingTrust() {
  return (
    <div className="mt-10 grid gap-12 lg:mt-14 lg:grid-cols-[1.2fr_1fr] lg:gap-20">
      <div>
        <h3 className="text-2xl font-semibold tracking-tight">Saved with a click</h3>
        <dl className="mt-4 divide-y border-y">
          {saved.map(([name, value]) => (
            <div key={name} className="flex flex-wrap items-baseline justify-between gap-x-6 pt-3 pb-2.5">
              <dt className="text-muted-foreground">{name}</dt>
              <dd className="font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="space-y-8 text-lg">
        <div>
          <h3 className="text-2xl font-semibold tracking-tight">Never saved</h3>
          <ul className="mt-3 space-y-2">
            {never.map((item) => (
              <li key={item} className="flex gap-2.5">
                <X aria-hidden="true" className="mt-0.5 size-6 shrink-0 text-muted-foreground" />
                {item}
              </li>
            ))}
          </ul>
        </div>
        <p className="max-w-[48ch] text-pretty text-muted-foreground">
          Two scrambled codes help to count people and spot fake clicks. They change every day, and the one made from the
          network is erased within 7 days.
        </p>
        <p className="max-w-[48ch] text-pretty text-muted-foreground">Known bots and chat previews are not counted as clicks.</p>
      </div>
    </div>
  );
}
