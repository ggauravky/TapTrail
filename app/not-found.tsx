import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/wordmark";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main id="main" className="flex flex-1 flex-col items-center gap-8 px-4 py-10 sm:justify-center">
      <Wordmark />
      <div className="w-full max-w-xl rounded-2xl bg-sign p-2 text-white">
        <div className="rounded-lg border-2 border-white/85 px-5 py-10 text-center sm:px-10">
          <h1 className="text-4xl font-bold tracking-tight">This trail ends here</h1>
          <p className="mt-3 text-lg text-pretty text-white/90">
            The address may be mistyped, or its owner turned the link off.
          </p>
        </div>
      </div>
      <Link href="/" className="rounded-sm font-semibold underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/60">
        Go to TapTrail
      </Link>
    </main>
  );
}
