import { Wordmark } from "@/components/wordmark";

/** One short message in the middle of an empty page: not found, stopped, and the like. */
export const MessagePage = ({ title, text, children }: { title: string; text: React.ReactNode; children: React.ReactNode }) => (
  <main id="main" className="flex flex-1 flex-col items-center justify-center px-5 py-16 text-center">
    <Wordmark />
    <h1 className="mt-10 text-title font-semibold text-balance">{title}</h1>
    <div className="mt-4 max-w-[46ch] text-lg text-pretty text-muted-foreground">{text}</div>
    <div className="mt-8 flex flex-wrap justify-center gap-3">{children}</div>
  </main>
);
