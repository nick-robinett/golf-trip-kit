"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  {
    href: "/",
    label: "Clubhouse",
    // A flag on a green: golf at a glance, and clearly different from Lodging's house.
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <ellipse cx="12" cy="19" rx="8.5" ry="2.8" stroke="currentColor" strokeWidth="1.8" fill="none" />
        <path d="M11 19V3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" fill="none" />
        <path d="M11.5 4l7 3-7 3z" fill="currentColor" />
      </svg>
    ),
  },
  {
    href: "/cup",
    label: "The Cup",
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M7.5 4h9v5a4.5 4.5 0 0 1-9 0z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" fill="none" />
        <path d="M7.5 5.5H5a2.5 2.5 0 0 0 2.8 3.9M16.5 5.5H19a2.5 2.5 0 0 1-2.8 3.9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" fill="none" />
        <path d="M12 13.5v3.5M8.5 20h7M9.5 17h5v3h-5z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" fill="none" />
      </svg>
    ),
  },
  {
    href: "/green-book",
    label: "Area map",
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 5.5C6.5 4.3 9.3 4.3 12 6c2.7-1.7 5.5-1.7 8-.5V19c-2.5-1.2-5.3-1.2-8 .5-2.7-1.7-5.5-1.7-8-.5z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" fill="none" />
        <path d="M12 6v13.5" stroke="currentColor" strokeWidth="1.8" fill="none" />
      </svg>
    ),
  },
  {
    href: "/lodging",
    label: "Lodging",
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 11l8-6.5 8 6.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <path d="M6 10v9.5h12V10" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" fill="none" />
        <path d="M10 19.5v-5h4v5" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" fill="none" />
      </svg>
    ),
  },
];

// Bottom navigation: Clubhouse (the trip board), The Cup (the tournament), Area map and Lodging.
export default function TabBar() {
  const path = usePathname();
  return (
    <>
      <div className="tabbar-space" aria-hidden="true" />
      <nav className="tabbar" aria-label="Sections">
        {TABS.map((t) => {
          const active = t.href === "/" ? path === "/" : path.startsWith(t.href);
          return (
            <Link key={t.href} href={t.href} className={active ? "tab on" : "tab"} aria-current={active ? "page" : undefined}>
              {t.icon}
              <span>{t.label}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
