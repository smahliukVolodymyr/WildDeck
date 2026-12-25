import { ImageResponse } from "next/og";
import { siteName } from "./site";
export const alt = "UNO Friends · 2–8 players";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export default function Image() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "linear-gradient(125deg,#100e22,#352968)",
        color: "#faf9ff",
      }}
    >
      <div
        style={{ display: "flex", flexDirection: "column", marginRight: 90 }}
      >
        <div style={{ fontSize: 115, fontWeight: 800, letterSpacing: -5 }}>
          {siteName}
        </div>
        <div style={{ fontSize: 40, color: "#dcff71", marginTop: 20 }}>
          2–8 players · UA / EN
        </div>
      </div>
      <div
        style={{
          display: "flex",
          position: "relative",
          width: 320,
          height: 340,
        }}
      >
        {["#ff727e", "#dcff71"].map((background, i) => (
          <div
            key={background}
            style={{
              display: "flex",
              position: "absolute",
              left: i * 85,
              top: i * 4,
              width: 210,
              height: 308,
              borderRadius: 36,
              background,
              transform: i ? "rotate(12deg)" : "rotate(-16deg)",
              border: "7px solid #211e38",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <svg width="144" height="176" viewBox="0 0 144 176">
              <path
                fill="#20152e"
                d="M72 0Q80 80 144 88Q80 96 72 176Q64 96 0 88Q64 80 72 0"
              />
            </svg>
          </div>
        ))}
      </div>
    </div>,
    size,
  );
}
