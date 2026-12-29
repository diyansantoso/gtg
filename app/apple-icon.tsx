import { ImageResponse } from "next/og";

// Ikon Apple/PWA 180x180: logo G GTG yang sama dengan kop dokumen,
// dibuat server agar tidak perlu file PNG biner di repo.
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #0A1829 0%, #142B4A 55%, #2563EB 100%)",
          borderRadius: 40,
          color: "#ffffff",
          fontSize: 118,
          fontWeight: 800,
          fontFamily: "sans-serif",
        }}
      >
        G
      </div>
    ),
    { ...size },
  );
}
