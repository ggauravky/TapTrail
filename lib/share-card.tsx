import { ImageResponse } from "next/og";
import { site } from "@/lib/site";

const SIZE = { width: 1200, height: 630 };
const svg = (inside: string, width: number, height: number, box = `0 0 ${width} ${height}`) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${box}">${inside}</svg>`)}`;

/** Dots, as behind the first part of the landing page. */
const dots = svg(
  '<defs><pattern id="g" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="12" cy="12" r="1.5" fill="#d3d5c9"/></pattern></defs><rect width="1200" height="630" fill="url(#g)"/>',
  1200,
  630,
);

/** The picture chat apps show beside a link to a page. `art` is the inside of an 800 by 450 SVG. */
export function shareCard({ kind, title, art }: { kind: string; title: string; art?: string }): ImageResponse {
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
          background: "#f8f8f3",
          color: "#171717",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={dots} alt="" width={1200} height={630} style={{ position: "absolute", left: 0, top: 0 }} />
        {art ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={svg(art, 560, 315, "0 0 800 450")}
            alt=""
            width={560}
            height={315}
            style={{ position: "absolute", right: 0, top: 0, borderBottomLeftRadius: 40, borderLeft: "2px solid #e5e5e5", borderBottom: "2px solid #e5e5e5" }}
          />
        ) : null}
        <div style={{ display: "flex", alignItems: "center", gap: 20, fontSize: 42 }}>
          <svg width="64" height="64" viewBox="0 0 32 32">
            <rect width="32" height="32" rx="7" fill="#17513b" />
            <rect x="7" y="12.5" width="8" height="14" rx="2" fill="#fff" />
            <rect x="17" y="5.5" width="8" height="14" rx="2" fill="#f2b705" />
          </svg>
          {site.name}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: art ? 18 : 28 }}>
          {/* A highlighted label with the two bars of the logo, like the changing word on the landing page. */}
          <div
            style={{
              display: "flex",
              position: "relative",
              alignSelf: "flex-start",
              padding: "8px 22px 10px",
              border: "4px solid #14704b",
              borderRadius: 16,
              background: "#e6f3ec",
              color: "#14704b",
              fontSize: 36,
              transform: "rotate(-1.5deg)",
            }}
          >
            {kind}
            <div style={{ position: "absolute", left: -18, bottom: -12, width: 9, height: 24, borderRadius: 3, background: "#f2b705" }} />
            <div style={{ position: "absolute", right: -18, top: -12, width: 9, height: 24, borderRadius: 3, background: "#f2b705" }} />
          </div>
          <div style={{ fontSize: art ? 72 : 84, lineHeight: 1.05, letterSpacing: "-0.04em", maxWidth: 1020 }}>{title}</div>
        </div>
      </div>
    ),
    SIZE,
  );
}
