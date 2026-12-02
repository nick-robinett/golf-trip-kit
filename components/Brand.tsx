"use client";

import { useId } from "react";
import { useSettings } from "@/components/Settings";

// The site's marks: a flag on a green. Colours are fixed brand values (keep in step with :root in globals.css).
// The trip's name (read aloud by screen readers) comes from the trip setup.
export const BRAND = {
  ink: "#0c1726",
  deep: "#17304a",
  cream: "#f2f5f8",
  accent: "#7cc6e8",
  fairway: "#a5d67c",
};

// Flag in a cup on a rolling green. Shared by the badge, the crest and the generated images.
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

// Text-free crest for small sizes, where ring lettering would be unreadable.
export function Badge({ size = 56, className }: { size?: number; className?: string }) {
  const { site } = useSettings();
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 200 200" role="img" aria-label={site.name}>
      <circle cx="100" cy="100" r="96" fill={BRAND.deep} stroke={BRAND.accent} strokeWidth="5" />
      <circle cx="100" cy="100" r="80" fill="none" stroke={BRAND.accent} strokeWidth="1.5" />
      <g transform="translate(0,-4)"><Emblem /></g>
    </svg>
  );
}

// Full crest with the place and year around the ring.
export function Crest({ size = 160, venue, year, className }: { size?: number; venue: string; year: string; className?: string }) {
  const id = useId().replace(/:/g, "");
  const { site } = useSettings();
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
      <Emblem />
    </svg>
  );
}
