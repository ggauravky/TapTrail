import { LandingHeader } from "@/components/landing-header";

export const inlineLink =
  "font-semibold underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/60 rounded-sm";

export const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="mt-10 [&_li]:mt-2 [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:marker:text-muted-foreground">
    <h2 className="text-2xl font-bold tracking-tight">{title}</h2>
    {children}
  </section>
);

/** The long public texts: privacy and terms. */
export function TextPage({ title, changed, children }: { title: string; changed: string; children: React.ReactNode }) {
  return (
    <>
      <LandingHeader />
      <main id="main" className="mx-auto w-full max-w-[70ch] flex-1 px-4 py-8 text-lg text-pretty sm:py-12">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
        <p className="mt-2 text-muted-foreground">Last changed on {changed}</p>
        {children}
      </main>
    </>
  );
}
