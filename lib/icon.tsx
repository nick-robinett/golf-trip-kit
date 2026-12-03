// The site icon (browser tab and iPhone home screen), drawn for next/og: the uploaded logo on the
// theme's dark color, or the flag mark on the accent color.
import { palette, type Theme } from "@/lib/theme";

export function FlagIcon({ theme, px, round = false }: { theme: Theme; px: number; round?: boolean }) {
  const { ink, accent } = palette(theme);
  const box = { width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", borderRadius: round ? px / 2 : 0 };
  if (theme.logo) {
    return (
      <div style={{ ...box, background: ink }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={theme.logo} width={px * 0.8} height={px * 0.8} style={{ objectFit: "contain" }} alt="" />
      </div>
    );
  }
  return (
    <div style={{ ...box, background: accent }}>
      <svg width={px * 0.84} height={px * 0.84} viewBox="0 0 120 120">
        <circle cx="60" cy="60" r="50" fill="none" stroke={ink} strokeWidth="2.5" />
        <line x1="50" y1="88" x2="50" y2="30" stroke={ink} strokeWidth="7" strokeLinecap="round" />
        <path d="M54,31 L86,42 L54,53 Z" fill={ink} />
        <ellipse cx="50" cy="89" rx="15" ry="4" fill={ink} />
      </svg>
    </div>
  );
}
