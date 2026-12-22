import Link from "next/link";

export default function LinkNotFound() {
  return (
    <div className="py-8">
      <h1 className="text-3xl font-semibold tracking-tight">This link is not in your list</h1>
      <p className="mt-2 max-w-[52ch] text-muted-foreground">
        The address may be mistyped, or the link belongs to another account.
      </p>
      <Link href="/dashboard" className="mt-4 inline-flex min-h-11 items-center underline underline-offset-4">
        Go to your links
      </Link>
    </div>
  );
}
