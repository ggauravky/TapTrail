import { ImageResponse } from "next/og";
import { drawnPages, shareImage, type PublicPage } from "@/lib/pages";
import { site } from "@/lib/site";

const nameOf = (page: PublicPage) => shareImage(page).split("/").at(-1)!;

/** All of them are drawn during the build. */
export const generateStaticParams = () => drawnPages.map((page) => ({ page: nameOf(page) }));

/** Thin squared lines, as behind the first part of the landing page. */
const lines = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><defs><pattern id="g" width="70" height="70" patternUnits="userSpaceOnUse"><path d="M70 0H0V70" fill="none" stroke="#ececec" stroke-width="2"/></pattern></defs><rect width="1200" height="630" fill="url(#g)"/></svg>',
)}`;

const kinds: Record<PublicPage["kind"], string> = { home: "", docs: "Guides", guide: "Guide", app: "Guide", legal: "About this site" };

/** The picture chat apps show beside a link to a page. */
export async function GET(_: Request, { params }: RouteContext<"/docs/share-image/[page]">) {
  const { page: name } = await params;
  const page = drawnPages.find((one) => nameOf(one) === name);
  if (!page) return new Response("Not found", { status: 404 });
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          width: "100%",
          height: "100%",
          padding: "66px 74px 72px",
          background: "#ffffff",
          color: "#171717",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={lines} alt="" width={1200} height={630} style={{ position: "absolute", left: 0, top: 0 }} />
        <div style={{ display: "flex", alignItems: "center", gap: 20, fontSize: 42 }}>
          <svg width="64" height="64" viewBox="0 0 32 32">
            <rect width="32" height="32" rx="7" fill="#17513b" />
            <rect x="7" y="12.5" width="8" height="14" rx="2" fill="#fff" />
            <rect x="17" y="5.5" width="8" height="14" rx="2" fill="#f2b705" />
          </svg>
          {site.name}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
          <div style={{ fontSize: 34, color: "#14704b" }}>{kinds[page.kind]}</div>
          <div style={{ fontSize: 84, lineHeight: 1.05, letterSpacing: "-0.04em", maxWidth: 1020 }}>{page.title}</div>
        </div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
