"use client";

import { useId } from "react";
import { useSettings } from "@/components/Settings";

// The site's marks: a flag on a green, or the trip's own logo once one is uploaded in setup.
// Colors come from the trip's theme (CSS variables set in app/layout.tsx; see lib/theme.ts).
// The trip's name (read aloud by screen readers) comes from the trip setup.
export const BRAND = {
  ink: "var(--ink)",
  deep: "var(--deep)",
  cream: "var(--cream)",
  accent: "var(--accent)",
  fairway: "var(--fairway)",
};

// Flag in a cup on a rolling green. Shared by the badge and the crest.
function Emblem() {
  return (
    <>
      <path d="M50,132 Q100,112 150,132" fill="none" stroke={BRAND.fairway} strokeWidth="2.6" strokeLinecap="round" />
      <ellipse cx="100" cy="126" rx="9" ry="2.6" fill={BRAND.cream} />
      <line x1="100" y1="125" x2="100" y2="58" stroke={BRAND.cream} strokeWidth="2.6" strokeLinecap="round" />
      <path d="M101.5,59 L130,68.5 L101.5,78 Z" fill={BRAND.accent} />
    </>
  );
}

// The uploaded logo, fitted inside a circle of radius r at the center.
function Logo({ src, r, clip }: { src: string; r: number; clip: string }) {
  const side = r * 2 * 0.86; // a little air inside the ring
  return (
    <>
      <clipPath id={clip}><circle cx="100" cy="100" r={r} /></clipPath>
      <image href={src} x={100 - side / 2} y={100 - side / 2} width={side} height={side} preserveAspectRatio="xMidYMid meet" clipPath={`url(#${clip})`} />
    </>
  );
}

// Text-free crest for small sizes, where ring lettering would be unreadable.
export function Badge({ size = 56, className }: { size?: number; className?: string }) {
  const { site, theme } = useSettings();
  const clip = useId().replace(/:/g, "") + "c";
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 200 200" role="img" aria-label={site.name}>
      <circle cx="100" cy="100" r="96" fill={BRAND.deep} stroke={BRAND.accent} strokeWidth="5" />
      {theme.logo ? <Logo src={theme.logo} r={84} clip={clip} /> : (
        <>
          <circle cx="100" cy="100" r="80" fill="none" stroke={BRAND.accent} strokeWidth="1.5" />
          <g transform="translate(0,-4)"><Emblem /></g>
        </>
      )}
    </svg>
  );
}

// Full crest with the place and year around the ring.
export function Crest({ size = 160, venue, year, className }: { size?: number; venue: string; year: string; className?: string }) {
  const id = useId().replace(/:/g, "");
  const { site, theme } = useSettings();
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 200 200" role="img" aria-label={`${site.name}, ${venue}, ${year}`}>
      <defs>
        <path id={`${id}t`} d="M26,100 a74,74 0 0,1 148,0" />
        <path id={`${id}b`} d="M15,100 a85,85 0 0,0 170,0" />
      </defs>
      <circle cx="100" cy="100" r="96" fill={BRAND.deep} stroke={BRAND.accent} strokeWidth="2" />
      <circle cx="100" cy="100" r="66" fill="none" stroke={BRAND.accent} strokeWidth="0.75" />
      <text style={{ fontFamily: "var(--body)", fontWeight: 600, fontSize: 11.5, letterSpacing: 3 }} fill={BRAND.cream}>
        <textPath href={`#${id}t`} startOffset="50%" textAnchor="middle">{venue.toUpperCase()}</textPath>
      </text>
      <text style={{ fontFamily: "var(--body)", fontWeight: 600, fontSize: 11.5, letterSpacing: 3 }} fill={BRAND.cream}>
        <textPath href={`#${id}b`} startOffset="50%" textAnchor="middle">{year.toUpperCase()}</textPath>
      </text>
      <circle cx="21" cy="100" r="2.2" fill={BRAND.accent} />
      <circle cx="179" cy="100" r="2.2" fill={BRAND.accent} />
      {theme.logo ? <Logo src={theme.logo} r={64} clip={`${id}c`} /> : <Emblem />}
    </svg>
  );
}
