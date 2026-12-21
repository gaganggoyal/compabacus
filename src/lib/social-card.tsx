import { ImageResponse } from "next/og";
import { site } from "./config";

export function socialCard(title: string, caption: string) {
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        background: "linear-gradient(135deg,#15123b,#342496)",
        color: "white",
        width: "100%",
        height: "100%",
        padding: 76,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 20, fontSize: 42, color: "#fcd34d" }}>
        <div style={{ display: "flex", gap: 8 }}>
          {[1, 2, 3].map((i) => (
            <div key={i} style={{ width: 25, height: 48, borderRadius: 16, background: "#fcd34d" }} />
          ))}
        </div>
        {site.shortName}
      </div>
      <div style={{ fontSize: 88, fontWeight: 700, lineHeight: 1.05 }}>{title}</div>
      <div style={{ fontSize: 38, color: "#fcd34d" }}>{caption}</div>
    </div>,
    { width: 1200, height: 630 },
  );
}
