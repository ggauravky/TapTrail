import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/wordmark";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main id="main" className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-5 py-3 sm:px-8">
      <Wordmark />
      <h1 className="mt-16 text-4xl font-semibold tracking-tight">This trail ends here</h1>
      <p className="mt-3 max-w-[52ch] text-lg text-muted-foreground">
        The address may be mistyped, or its owner turned the link off.
      </p>
      <Link href="/" className="mt-6 self-start underline underline-offset-4">
        Go to TapTrail
      </Link>
    </main>
  );
}
