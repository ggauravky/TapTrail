import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EditorHeader } from "@/components/editor-header";
import { EditorSkeleton } from "@/components/links-states";
import { QrStudio } from "@/components/qr-studio";
import { requireSpace } from "@/lib/teams/space";
import { getOwnLink, toItem } from "@/lib/links/queries";
import { QR_SOURCE, taggedUrl } from "@/lib/links/source";
import { getKit, listStyles } from "@/lib/qr/queries";

type Props = PageProps<"/dashboard/links/[id]/qr">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const link = await getOwnLink((await requireSpace()).id, (await params).id);
  return { title: link ? `QR code for ${link.code}` : "Link not found" };
}

async function Editor({ params }: Pick<Props, "params">) {
  const space = await requireSpace();
  const { id } = await params;
  const [row, styles, kit] = await Promise.all([getOwnLink(space.id, id), listStyles(space.id), getKit(space.id)]);
  if (!row) notFound();
  const { code, url, state } = toItem(row, new Date());

  return (
    <>
      <EditorHeader id={row.id} code={code} title="Customise QR code" open="code" />
      {/* The tag counts scans apart from clicks. */}
      <QrStudio link={{ code, url, state, target: taggedUrl(url, QR_SOURCE) }} styles={styles} kit={kit} />
    </>
  );
}

export default function QrPage({ params }: Props) {
  return (
    <Suspense fallback={<EditorSkeleton />}>
      <Editor params={params} />
    </Suspense>
  );
}
