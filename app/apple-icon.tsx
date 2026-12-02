import { ImageResponse } from "next/og";

// Home-screen icon for iPhones: the flag mark.
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#7cc6e8" }}>
        <svg width="150" height="150" viewBox="0 0 120 120">
          <circle cx="60" cy="60" r="50" fill="none" stroke="#0c1726" strokeWidth="2.5" />
          <line x1="50" y1="88" x2="50" y2="30" stroke="#0c1726" strokeWidth="7" strokeLinecap="round" />
          <path d="M54,31 L86,42 L54,53 Z" fill="#0c1726" />
          <ellipse cx="50" cy="89" rx="15" ry="4" fill="#0c1726" />
        </svg>
      </div>
    ),
    size
  );
}
