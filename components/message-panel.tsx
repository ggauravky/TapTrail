import { TrailMarker } from "@/components/trail-marker";

/** Fills a dashboard page that has nothing else to show: empty, missing or failed. */
export const MessagePanel = ({
  title,
  text,
  alert = false,
  heading: Heading = "h1",
  children,
}: {
  title: string;
  text: string;
  alert?: boolean;
  heading?: "h1" | "h2";
  children: React.ReactNode;
}) => (
  <section role={alert ? "alert" : undefined} className="rounded-2xl border bg-card px-5 py-16 text-center shadow-card sm:py-20">
    <TrailMarker active={false} className="h-8 w-4" />
    <Heading className="mt-5 text-2xl font-semibold tracking-tight text-balance">{title}</Heading>
    <p className="mx-auto mt-2 max-w-[48ch] text-pretty text-muted-foreground">{text}</p>
    <div className="mt-7">{children}</div>
  </section>
);
