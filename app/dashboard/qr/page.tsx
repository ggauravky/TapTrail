import type { Metadata } from "next";
import { Suspense } from "react";
import { NoLinks, StudioSkeleton } from "@/components/links-states";
import { QrStudio } from "@/components/qr-studio";
import { requireUserId } from "@/lib/auth";
import { getOwnLink, linkItems, toItem } from "@/lib/links/queries";
import { QR_SOURCE, taggedUrl } from "@/lib/links/source";
import { getKit, listStyles } from "@/lib/qr/queries";

export const metadata: Metadata = { title: "QR codes" };

type Props = PageProps<"/dashboard/qr">;

async function Studio({ searchParams }: Pick<Props, "searchParams">) {
  const userId = await requireUserId();
  const wanted = (await searchParams).link;
  const [items, styles, kit] = await Promise.all([linkItems(userId), listStyles(userId), getKit(userId)]);
  if (items.length === 0) return <NoLinks />;

  // The list holds the newest links only, so an older one is fetched on its own.
  if (typeof wanted === "string" && !items.some(({ id }) => id === wanted)) {
    const older = await getOwnLink(userId, wanted);
    if (older) items.unshift(toItem(older, new Date()));
  }
  const links = items.map(({ id, code, url, state }) => ({
    id,
    code,
    url,
    state,
    // The tag counts scans apart from clicks.
    target: taggedUrl(url, QR_SOURCE),
  }));
  const start = links.find(({ id }) => id === wanted)?.id ?? links[0].id;
  return <QrStudio key={start} links={links} start={start} styles={styles} kit={kit} />;
}

export default function QrPage(props: Props) {
  return (
    <>
      <h1 className="mb-6 text-3xl font-bold tracking-tight">QR codes</h1>
      <Suspense fallback={<StudioSkeleton />}>
        <Studio {...props} />
      </Suspense>
    </>
  );
}
