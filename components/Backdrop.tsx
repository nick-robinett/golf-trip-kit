"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";

export type Photo = "hills" | "green" | "tee";

const PHOTOS: { id: Photo; position: string }[] = [
  { id: "hills", position: "50% 30%" },
  { id: "green", position: "62% 50%" },
  { id: "tee", position: "50% 55%" },
];

// Full-screen photo that drifts slowly. Pass `only` on pages that show a single photo so the others never load.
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
      <ellipse cx="7.5" cy="19.1" rx="7.5" ry="1.5" fill="#a5d67c" opacity="0.55" />
      <ellipse cx="3" cy="19" rx="2.5" ry="0.95" fill="#06100b" />
      <path d="M3 1v18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />
      <path d="M4 2l11 4-11 4z" fill="currentColor" />
      <circle cx="11.6" cy="17.2" r="2.1" fill="#ffffff" stroke="#0c1726" strokeWidth="0.5" />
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
