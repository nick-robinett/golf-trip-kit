import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fetchSettings } from "@/lib/settings-server";
import { palette } from "@/lib/theme";

// The card people see when the trip link is texted or shared. Names come from the trip setup.
export const alt = "Golf trip: who's in, the dates and the plan";
export const revalidate = 60;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";


async function font(pkg: string, file: string) {
  return readFile(join(process.cwd(), "node_modules", "@fontsource", pkg, "files", file));
}

export default async function Image() {
  const { site: SITE, theme } = await fetchSettings();
  // The trip's colors and logo (lib/theme.ts).
  const { ink: INK, deep: DEEP, cream: CREAM, accent: ACCENT, fairway: FAIRWAY } = palette(theme);
  const words = SITE.name.split(" ");
  const tail = words.pop() ?? "";
  const head = words.join(" ");
  const [serif, serifItalic, sans] = await Promise.all([
    font("cormorant-garamond", "cormorant-garamond-latin-600-normal.woff"),
    font("cormorant-garamond", "cormorant-garamond-latin-500-italic.woff"),
    font("dm-sans", "dm-sans-latin-600-normal.woff"),
  ]);

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", background: DEEP, padding: "0 80px", gap: 64, border: `14px solid ${INK}` }}>
        {theme.logo ? (
          <div style={{ width: 330, height: 330, flex: "none", display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 165, background: INK, border: `4px solid ${ACCENT}` }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={theme.logo} width={250} height={250} style={{ objectFit: "contain" }} alt="" />
          </div>
        ) : <svg width="330" height="330" viewBox="0 0 200 200">
          <circle cx="100" cy="100" r="96" fill={INK} stroke={ACCENT} strokeWidth="4" />
          <circle cx="100" cy="100" r="80" fill="none" stroke={ACCENT} strokeWidth="1.5" />
          <path d="M50,128 Q100,108 150,128" fill="none" stroke={FAIRWAY} strokeWidth="2.6" strokeLinecap="round" />
          <ellipse cx="100" cy="122" rx="9" ry="2.6" fill={CREAM} />
          <line x1="100" y1="121" x2="100" y2="54" stroke={CREAM} strokeWidth="2.6" strokeLinecap="round" />
          <path d="M101.5,55 L130,64.5 L101.5,74 Z" fill={ACCENT} />
        </svg>}
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontFamily: "Serif", fontSize: SITE.name.length > 14 ? 96 : 120, lineHeight: 1, color: CREAM }}>
            {head}{head ? " " : ""}<span style={{ fontFamily: "SerifItalic", color: ACCENT }}>{tail}</span>
          </div>
          <div style={{ width: 300, height: 2, background: ACCENT, margin: "26px 0 24px" }} />
          <div style={{ fontFamily: "Sans", fontSize: 26, letterSpacing: 5, color: CREAM }}>{SITE.place.toUpperCase()}</div>
          <div style={{ fontFamily: "Sans", fontSize: 26, letterSpacing: 5, color: FAIRWAY, marginTop: 12 }}>{`GOLF TRIP · ${SITE.year}`}</div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Serif", data: serif, weight: 600, style: "normal" },
        { name: "SerifItalic", data: serifItalic, weight: 500, style: "italic" },
        { name: "Sans", data: sans, weight: 600, style: "normal" },
      ],
    }
  );
}
