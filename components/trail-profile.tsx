import { TrailMarker } from "@/components/trail-marker";

const steps = [
  {
    title: "Shorten",
    text: "Paste a long address. Take a random code or pick your own name.",
    offset: "sm:pt-28",
  },
  {
    title: "Share",
    text: "Send the short link or print its QR code. Change where it leads at any time.",
    offset: "sm:pt-16",
  },
  {
    title: "Read the trail",
    text: "See when people came, from which country, on what device and through which site.",
    offset: "sm:pt-4",
  },
];

/** The climb from long link to stats. Decorative line, real ordered steps. */
export function TrailProfile() {
  return (
    <div className="relative isolate">
      <svg
        aria-hidden="true"
        viewBox="0 0 1200 320"
        preserveAspectRatio="none"
        className="absolute inset-0 -z-10 hidden size-full sm:block"
      >
        <path
          d="M0 150 C80 138 130 132 200 136 S330 112 420 92 S560 104 640 78 S790 34 860 36 S1040 14 1200 22 V320 H0 Z"
          className="fill-trail"
        />
      </svg>
      <ol className="mx-auto grid max-w-6xl gap-8 bg-trail px-5 py-10 text-white sm:grid-cols-3 sm:gap-10 sm:bg-transparent sm:px-8 sm:pt-28 sm:pb-14">
        {steps.map((step) => (
          <li key={step.title} className={step.offset}>
            <div className="flex items-center gap-3">
              <TrailMarker className="h-7 w-3.5" />
              <h2 className="text-xl font-semibold">{step.title}</h2>
            </div>
            <p className="mt-3 max-w-[34ch] leading-relaxed">{step.text}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
