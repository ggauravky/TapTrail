import { JobSteps } from "@/components/landing/job-steps";
import { Heading, More, Part, SampleCode, wrap } from "@/components/landing/parts";
import { clicksThisWeek, portfolio, person, week } from "@/lib/landing/sample";
import { cn } from "cn";

const steps = [
  { title: "Give it a name", text: "A long address becomes one that people can read, say and remember.", href: "#control", more: "Names and control" },
  { title: "Print it", text: "The same link is a QR code for your poster, table or window.", href: "#print", more: "QR codes and posters" },
  { title: "Put it on your page", text: "It can be a button on your bio page too.", href: "#page", more: "Your own page" },
  { title: "See who came", text: `${clicksThisWeek} clicks this week, most of them from Instagram.`, href: "#statistics", more: "Statistics" },
  { title: "Change your mind", text: "New project? Point the link there. The printed code still works.", href: "#print", more: "Change a printed code" },
];

/** One card in five states. `data-step` around it says which, and app/globals.css moves it there. */
const JobCard = () => (
  <div aria-hidden="true" className="job">
    <div className="job-phone rounded-[2.25rem] bg-landing-night p-2 shadow-float ring-1 ring-white/10">
      <div className="size-full rounded-[1.75rem] bg-landing-green pt-5 text-center text-white">
        <p className="mx-auto grid size-11 place-items-center rounded-full bg-landing-sun text-lg font-bold text-landing-sun-ink">{person.name[0]}</p>
        <p className="mt-1.5 font-semibold">{person.name}</p>
      </div>
    </div>
    <div className="job-card">
      <div className="job-face flex flex-col bg-card p-6 dark:ring-1 dark:ring-white/10">
        <p className="flex items-center gap-3 text-3xl font-bold tracking-tight">
          <span className="h-7 w-3 rounded-[3px] bg-trail" />/{portfolio.name}
        </p>
        <div className="relative mt-6 flex-1">
          <div className="job-1 absolute inset-0 flex flex-col justify-end">
            <p className="text-muted-foreground">Before</p>
            <p className="mt-1 text-lg leading-snug text-muted-foreground line-through decoration-1 wrap-anywhere">{portfolio.destination}</p>
          </div>
          <div className="job-3 absolute inset-0 flex flex-col">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/landing/project.svg" alt="" width="240" height="170" loading="lazy" className="min-h-0 flex-1 rounded-xl object-cover" />
            <p className="mt-4 rounded-full bg-primary py-3 text-center text-xl font-semibold text-primary-foreground">See my projects</p>
          </div>
          <div className="job-4 absolute inset-0 flex flex-col justify-end">
            <p className="text-5xl font-bold tracking-tight">{clicksThisWeek}</p>
            <p className="text-muted-foreground">clicks in the last 7 days</p>
            <span className="job-bars mt-5 flex h-28 items-end gap-2">
              {week.map((clicks, day) => (
                <span key={day} className="flex-1 origin-bottom rounded-t-[3px] bg-trail" style={{ height: `${(clicks / Math.max(...week)) * 100}%`, transitionDelay: `${day * 50}ms` }} />
              ))}
            </span>
          </div>
        </div>
      </div>
      <div className="job-face job-back flex flex-col bg-landing-green p-6 text-white">
        <p className="text-5xl leading-[0.95] font-bold tracking-[-0.04em]">See what I build</p>
        <p className="mt-3 text-lg text-landing-green-soft">{person.work}</p>
        <div className="mt-auto w-36 rounded-xl bg-white p-3">
          <SampleCode className="text-landing-green" />
        </div>
      </div>
    </div>
    <div className="job-to rounded-full border bg-card px-5 py-2.5 shadow-card">
      <span className="job-old truncate">→ …vercel.app/projects</span>
      <span className="job-new truncate font-semibold text-trail">→ …/projects/taptrail</span>
    </div>
  </div>
);

export const FiveJobs = () => (
  <Part id="story" ground="page" trail={false}>
    <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="trail-turn">
      <path d="M100 0C100 70 0 30 0 100" />
    </svg>
    <span aria-hidden="true" className="trail top-20! sm:top-28! lg:top-32!">
      <span className="trail-marks top-0!" />
    </span>
    <div className={wrap}>
      <Heading id="story" title="Follow one link around.">
        Gaurav shares one link to{" "}
        <a href={person.site} className="rounded-sm text-foreground underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/60">
          a portfolio
        </a>
        . Here is what it can do.
      </Heading>
      <JobSteps card={<JobCard />}>
        {steps.map(({ title, text, href, more }, index) => (
          <li key={title} data-job={index + 1} className="job-step">
            <div className="lg:max-w-md">
              <h3 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                <span className="text-trail">{index + 1}.</span> {title}
              </h3>
              <p className="mt-3 text-lg text-pretty text-muted-foreground">{text}</p>
              <More href={href} className="mt-2">
                {more}
              </More>
            </div>
            <div data-step={index + 1} className={cn("job-still", index % 2 === 1 && "md:order-first")}>
              <JobCard />
            </div>
          </li>
        ))}
      </JobSteps>
    </div>
  </Part>
);
