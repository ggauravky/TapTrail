import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EditorHeader } from "@/components/editor-header";
import { EditorSkeleton } from "@/components/links-states";
import { PosterStudio } from "@/components/poster-studio";
import { requireUserId } from "@/lib/auth";
import { getOwnLink, toItem } from "@/lib/links/queries";
import { TEMPLATES, templates } from "@/lib/posters/content";
import { getPoster } from "@/lib/posters/queries";
import { getKit, listStyles } from "@/lib/qr/queries";

type Props = PageProps<"/dashboard/links/[id]/qr/designs/[template]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { template } = await params;
  return { title: TEMPLATES.find((name) => name === template) ? templates[template as never as "poster"].name : "Not found" };
}

/** `?design=` opens a saved design. Without it, the template starts with its sample. */
async function Editor({ params, searchParams }: Props) {
  const userId = await requireUserId();
  const [{ id, template: name }, { design }] = await Promise.all([params, searchParams]);
  const template = TEMPLATES.find((known) => known === name);
  const [row, saved, styles, kit] = await Promise.all([
    getOwnLink(userId, id),
    typeof design === "string" ? getPoster(userId, design) : null,
    listStyles(userId),
    getKit(userId),
  ]);
  if (!row || !template) notFound();
  // A design opens only on its own link and template, because its printed copies belong to them.
  if (design !== undefined && (saved?.linkId !== row.id || saved.template !== template)) notFound();
  const { code, url, state } = toItem(row, new Date());

  return (
    <>
      <EditorHeader
        id={row.id}
        code={code}
        title={templates[template].name}
        open="designs"
        back={{ href: `/dashboard/links/${row.id}/qr/designs`, label: "Back to all templates" }}
      />
      <PosterStudio link={{ id: row.id, code, url, state }} template={template} saved={saved} styles={styles} kit={kit} />
    </>
  );
}

export default function DesignPage(props: Props) {
  return (
    <Suspense fallback={<EditorSkeleton />}>
      <Editor {...props} />
    </Suspense>
  );
}
