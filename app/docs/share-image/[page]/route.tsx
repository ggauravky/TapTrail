import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { pagesOf, shareImage, type PublicPage } from "@/lib/pages";
import { site } from "@/lib/site";

const nameOf = (page: PublicPage) => shareImage(page).split("/").at(-1)!;

/** All of them are drawn during the build. */
export const generateStaticParams = () => pagesOf("guide").map((page) => ({ page: nameOf(page) }));

const lines = () =>
  `data:image/svg+xml;base64,${readFileSync(join(process.cwd(), "public/contours.svg")).toString("base64")}`;

/** The picture chat apps show beside a link to a guide. */
export async function GET(_: Request, { params }: RouteContext<"/docs/share-image/[page]">) {
  const { page: name } = await params;
  const page = pagesOf("guide").find((one) => nameOf(one) === name);
  if (!page) return new Response("Not found", { status: 404 });
  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", padding: 18, background: "#17513b", color: "#fff" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={lines()} alt="" width={1200} height={700} style={{ position: "absolute", left: 0, top: -35 }} />
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            width: "100%",
            padding: "48px 56px 60px",
            border: "4px solid #e8eeea",
            borderRadius: 30,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 20, fontSize: 42 }}>
            <svg width="64" height="64" viewBox="0 0 32 32">
              <rect width="32" height="32" rx="7" fill="#0f3a2a" />
              <rect x="7" y="12.5" width="8" height="14" rx="2" fill="#fff" />
              <rect x="17" y="5.5" width="8" height="14" rx="2" fill="#f2b705" />
            </svg>
            {site.name}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 34 }}>
            <div style={{ width: 34, height: 70, borderRadius: 7, background: "#f2b705" }} />
            <div style={{ fontSize: 84, lineHeight: 1.05, letterSpacing: "-0.03em", maxWidth: 980 }}>{page.title}</div>
          </div>
        </div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
