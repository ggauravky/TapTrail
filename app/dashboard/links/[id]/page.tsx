import { ArrowLeft, Download } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ActiveToggle, CopyButton, DestinationEditor } from "@/components/link-controls";
import { LinkStats } from "@/components/link-stats";
import { StatsSkeleton } from "@/components/links-states";
import { buttonVariants } from "@/components/ui/button";
import { requireUserId } from "@/lib/auth";
import { getOwnLink } from "@/lib/links/queries";
import { shortUrl } from "@/lib/links/short-url";
import { getStats } from "@/lib/stats/queries";
import { parseRange } from "@/lib/stats/series";

export const metadata: Metadata = { title: "Link" };

type Props = PageProps<"/dashboard/links/[id]">;

async function LinkDetail({ params, searchParams }: Props) {
  const userId = await requireUserId();
  const [{ id }, { days }] = await Promise.all([params, searchParams]);
  const range = parseRange(days);
  const [link, stats] = await Promise.all([getOwnLink(userId, id), getStats(userId, id, range)]);
  if (!link || !stats) notFound();

  const url = shortUrl(link.code);
  const active = !link.disabledAt;
  const qr = `/api/links/${link.id}/qr`;

  return (
    <div className="py-6 lg:py-8">
      <Link
        href="/dashboard"
        className="mb-4 inline-flex min-h-11 items-center gap-2 rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring lg:hidden"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        All links
      </Link>

      <div className="flex flex-col gap-6 sm:flex-row sm:justify-between">
        <div className="min-w-0 flex-1">
          <h1 className="text-3xl font-semibold tracking-tight break-all sm:text-4xl">
            /{link.code}
          </h1>
          <p className="mt-1 break-all">
            {url.replace(/^https?:\/\//, "")}
            {active ? null : (
              <span className="text-muted-foreground"> is off. Visitors see “This trail ends here”.</span>
            )}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <CopyButton url={url} />
            <ActiveToggle id={link.id} active={active} />
          </div>
          <div className="mt-3">
            <DestinationEditor key={link.id} id={link.id} destination={link.destination} />
          </div>
        </div>

        <figure className="flex shrink-0 items-center gap-4 sm:w-40 sm:flex-col sm:items-stretch sm:gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- private, per-user SVG */}
          <img
            src={qr}
            alt={`QR code that opens ${url}`}
            width={160}
            height={160}
            className="size-32 rounded-lg border bg-white sm:size-40"
          />
          <figcaption className="flex flex-col sm:flex-row sm:justify-between">
            {["png", "svg"].map((format) => (
              <a
                key={format}
                href={`${qr}?format=${format}&download`}
                download
                className={buttonVariants({ variant: "ghost", className: "h-11 gap-1.5 px-2" })}
              >
                <Download aria-hidden="true" />
                <span className="sr-only">Download QR code as </span>
                {format.toUpperCase()}
              </a>
            ))}
          </figcaption>
        </figure>
      </div>

      <LinkStats id={link.id} range={range} total={link.totalClicks} stats={stats} />
    </div>
  );
}

export default function LinkPage(props: Props) {
  return (
    <Suspense fallback={<StatsSkeleton />}>
      <LinkDetail {...props} />
    </Suspense>
  );
}
