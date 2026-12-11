import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, DM_Sans } from "next/font/google";
import "./globals.css";
import EasterGolfer from "@/components/EasterGolfer";
import { SettingsProvider } from "@/components/Settings";
import { fetchSettings } from "@/lib/settings-server";
import { tripSpan } from "@/lib/settings";
import { cssVars, palette } from "@/lib/theme";

const display = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  variable: "--font-display",
});
const body = DM_Sans({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-body" });

// The browser tab and link preview take the trip's names from its setup (trips.settings).
export async function generateMetadata(): Promise<Metadata> {
  const settings = await fetchSettings();
  const { site } = settings;
  const span = tripSpan(settings);
  const title = `${site.name} · ${site.place} ${site.year}`;
  const description = `A golf trip to ${site.place}${span ? `, ${span}` : ""}. See who's in and which dates work.`;
  // The live address for link previews: Vercel's production address when it's there, else what setup saved.
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  let metadataBase: URL | undefined;
  try {
    metadataBase = new URL(vercel ? `https://${vercel}` : site.url);
  } catch {
    metadataBase = undefined; // an odd saved address shouldn't break every page
  }
  return {
    metadataBase,
    title,
    description,
    openGraph: { title, description, siteName: site.name, type: "website" },
    twitter: { card: "summary_large_image", title, description },
  };
}
export async function generateViewport(): Promise<Viewport> {
  const { theme } = await fetchSettings();
  return { width: "device-width", initialScale: 1, themeColor: palette(theme).ink, viewportFit: "cover" };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const settings = await fetchSettings();
  // The trip's colors as CSS variables (see lib/theme.ts), so pages arrive already in its look.
  const colors = cssVars(palette(settings.theme)) as React.CSSProperties;
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`} style={colors}>
      <body>
        <SettingsProvider value={settings}>
          {children}
          <EasterGolfer />
        </SettingsProvider>
      </body>
    </html>
  );
}
