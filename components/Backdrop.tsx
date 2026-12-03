"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";

// "scene" is a drawing in the trip's colors (no photo); "green" and "tee" are golf photos.
export type Photo = "scene" | "green" | "tee";

const PHOTOS: { id: Exclude<Photo, "scene">; position: string }[] = [
  { id: "green", position: "62% 50%" },
  { id: "tee", position: "50% 55%" },
];

// Rolling hills, a fairway and a flag, drawn with the theme's colors so it suits any trip and any preset.
function Scene({ on }: { on: boolean }) {
  const hill = (d: string, o: number) => <path d={d} fill="var(--fairway)" fillOpacity={o} />;
  return (
    <svg className={on ? "backdrop-art on" : "backdrop-art"} viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="scene-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: "var(--deep)" }} />
          <stop offset="0.7" style={{ stopColor: "var(--ink)" }} />
        </linearGradient>
        <radialGradient id="scene-glow" cx="0.56" cy="0.28" r="0.5">
          <stop offset="0" style={{ stopColor: "var(--accent)", stopOpacity: 0.35 }} />
          <stop offset="1" style={{ stopColor: "var(--accent)", stopOpacity: 0 }} />
        </radialGradient>
      </defs>
      <rect width="1600" height="1000" fill="url(#scene-sky)" />
      <rect width="1600" height="1000" fill="url(#scene-glow)" />
      <circle cx="900" cy="280" r="46" fill="var(--cream)" fillOpacity="0.12" />
      {hill("M0 520 C 220 440 420 470 640 430 S 1080 400 1300 450 S 1520 470 1600 440 V1000 H0Z", 0.09)}
      {hill("M0 610 C 260 540 520 600 760 560 S 1240 520 1600 580 V1000 H0Z", 0.14)}
      {hill("M0 700 C 300 640 620 700 900 660 S 1380 640 1600 690 V1000 H0Z", 0.2)}
      {hill("M-40 860 C 300 760 700 780 1000 760 S 1500 790 1640 770 V1000 H-40Z", 0.3)}
      {/* The green and flag sit just right of center, inside what a portrait phone shows. */}
      <ellipse cx="880" cy="772" rx="130" ry="18" fill="var(--fairway)" fillOpacity="0.4" />
      <line x1="890" y1="770" x2="890" y2="650" stroke="var(--cream)" strokeOpacity="0.7" strokeWidth="4" strokeLinecap="round" />
      <path d="M892 652 L944 669 L892 686 Z" fill="var(--accent)" fillOpacity="0.85" />
    </svg>
  );
}

// Full-screen background that drifts slowly. Pass `only` on pages that show a single one so the photos never load.
export default function Backdrop({ photo, only = false, deep = false }: { photo: Photo; only?: boolean; deep?: boolean }) {
  const dim = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => {
      if (dim.current) dim.current.style.opacity = String(Math.min(window.scrollY / (window.innerHeight * 0.7), 1) * 0.5);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <>
      <div className="backdrop" aria-hidden="true">
        {(!only || photo === "scene") && <Scene on={photo === "scene"} />}
        {PHOTOS.filter((p) => !only || p.id === photo).map((p) => (
          <Image
            key={p.id}
            src={`/photos/${p.id}.jpg`}
            alt=""
            fill
            sizes="100vw"
            priority={p.id === photo}
            className={p.id === photo ? "on" : ""}
            style={{ objectPosition: p.position }}
          />
        ))}
      </div>
      <div className={deep ? "scrim deep" : "scrim"} />
      <div className="dim" ref={dim} />
    </>
  );
}

// The Thursday flag: a pin in its hole with a ball resting beside it. It's the hidden switch for the golfer easter egg.
export function FlagHole() {
  return (
    <svg className="flag flag-hole" viewBox="0 0 16 20" aria-hidden="true">
      <ellipse cx="7.5" cy="19.1" rx="7.5" ry="1.5" fill="var(--fairway)" opacity="0.55" />
      <ellipse cx="3" cy="19" rx="2.5" ry="0.95" fill="#06100b" />
      <path d="M3 1v18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />
      <path d="M4 2l11 4-11 4z" fill="currentColor" />
      <circle cx="11.6" cy="17.2" r="2.1" fill="#ffffff" stroke="var(--ink)" strokeWidth="0.5" />
    </svg>
  );
}

export function Flag() {
  return (
    <svg className="flag" viewBox="0 0 16 20" aria-hidden="true">
      <path d="M3 1v18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />
      <path d="M4 2l11 4-11 4z" fill="currentColor" />
    </svg>
  );
}
