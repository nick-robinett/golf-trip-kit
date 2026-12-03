"use client";

import { useEffect, useRef, useState } from "react";
import { StepFoot } from "@/components/setup/parts";
import { THEMES, cssVars, palette, type Theme } from "@/lib/theme";
import type { StepProps } from "@/components/setup/types";

const MAX_SIDE = 256; // logos are shown small, so this keeps them light (saved with the rest of the setup)
const MAX_BYTES = 120_000;

// Shrinks an uploaded image to fit MAX_SIDE and returns it as a PNG data URL (keeps transparency).
async function shrink(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => bad(new Error("That file isn't an image this browser can open."));
      i.src = url;
    });
    for (const side of [MAX_SIDE, 192, 128]) {
      const scale = Math.min(1, side / Math.max(img.naturalWidth || side, img.naturalHeight || side));
      const w = Math.max(1, Math.round((img.naturalWidth || side) * scale));
      const h = Math.max(1, Math.round((img.naturalHeight || side) * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w; canvas.height = h;
      canvas.getContext("2d")!.drawImage(img, 0, 0, w, h);
      const data = canvas.toDataURL("image/png");
      if (data.length <= MAX_BYTES) return data;
    }
    throw new Error("That image is too detailed to use as a logo. Try a simpler or smaller one.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Shows the look on the whole page while choosing; puts the saved look back on leaving without saving.
function useLivePreview(theme: Theme, saved: Theme) {
  useEffect(() => {
    const vars = cssVars(palette(theme));
    for (const [k, v] of Object.entries(vars)) document.documentElement.style.setProperty(k, v);
  }, [theme]);
  useEffect(() => () => {
    const vars = cssVars(palette(saved));
    for (const [k, v] of Object.entries(vars)) document.documentElement.style.setProperty(k, v);
  }, [saved]);
}

// Step 2: colors and logo.
export default function LookStep({ s, save, next, saving, fail }: StepProps) {
  const [theme, setTheme] = useState<Theme>(s.theme);
  const [saved, setSaved] = useState<Theme>(s.theme);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  useLivePreview(theme, saved);
  const p = palette(theme);

  const upload = async (f: File | undefined) => {
    if (!f) return;
    if (!f.type.startsWith("image/")) return fail("Pick an image file (PNG, JPG or SVG).");
    setBusy(true);
    try { setTheme({ ...theme, logo: await shrink(f) }); } catch (e) { fail((e as Error).message); }
    setBusy(false);
    if (file.current) file.current.value = "";
  };
  const submit = async () => {
    const clean: Theme = { preset: theme.preset };
    if (theme.accent) clean.accent = theme.accent;
    if (theme.logo) clean.logo = theme.logo;
    if (await save({ theme: clean })) { setSaved(clean); next(); }
  };

  return (
    <>
      <p className="setup-lede">Pick colors for the whole site, and add a logo if your trip has one. You&apos;ll see it on this page as you choose.</p>
      <div className="setup-themes" role="radiogroup" aria-label="Colors">
        {THEMES.map((t) => (
          <label key={t.id} className={theme.preset === t.id ? "setup-theme on" : "setup-theme"}>
            <input type="radio" name="theme" checked={theme.preset === t.id} onChange={() => setTheme({ ...theme, preset: t.id, accent: undefined })} />
            <span className="setup-swatches" aria-hidden="true">
              {[t.colors.ink, t.colors.deep, t.colors.accent, t.colors.fairway].map((c, i) => <i key={i} style={{ background: c }} />)}
            </span>
            {t.label}
          </label>
        ))}
      </div>

      <div className="desk-form setup-gap">
        <label className="setup-check">
          <input type="checkbox" checked={!!theme.accent} onChange={(e) => setTheme({ ...theme, accent: e.target.checked ? p.accent : undefined })} />
          Use my own accent color
        </label>
        {theme.accent && (
          <label>Accent color
            <input type="color" className="setup-color wide" value={theme.accent} onChange={(e) => setTheme({ ...theme, accent: e.target.value })} />
            <small className="setup-hint">Used for headings, buttons and the flag. A light, bright color reads best on the dark background.</small>
          </label>
        )}
      </div>

      <h3 className="setup-sub">Logo</h3>
      <div className="desk-form setup-logo">
        <svg width="96" height="96" viewBox="0 0 200 200" role="img" aria-label="Logo preview">
          <circle cx="100" cy="100" r="96" fill="var(--deep)" stroke="var(--accent)" strokeWidth="5" />
          {theme.logo ? (
            <>
              <clipPath id="logo-preview"><circle cx="100" cy="100" r="84" /></clipPath>
              <image href={theme.logo} x="28" y="28" width="144" height="144" preserveAspectRatio="xMidYMid meet" clipPath="url(#logo-preview)" />
            </>
          ) : (
            <g transform="translate(0,-4)">
              <path d="M50,132 Q100,112 150,132" fill="none" stroke="var(--fairway)" strokeWidth="2.6" strokeLinecap="round" />
              <line x1="100" y1="125" x2="100" y2="58" stroke="var(--cream)" strokeWidth="2.6" strokeLinecap="round" />
              <path d="M101.5,59 L130,68.5 L101.5,78 Z" fill="var(--accent)" />
            </g>
          )}
        </svg>
        <div className="setup-logo-side">
          <p className="desk-sub muted">{theme.logo ? "Your logo replaces the flag on every page, the tab icon and the link preview." : "No logo: the site uses the flag. A square image with a clear background works best."}</p>
          <div className="desk-actions">
            <button type="button" className="desk-btn" disabled={busy} onClick={() => file.current?.click()}>{busy ? "Working…" : theme.logo ? "Change logo" : "Upload a logo"}</button>
            {theme.logo && <button type="button" className="desk-btn danger" onClick={() => setTheme({ ...theme, logo: undefined })}>Remove</button>}
          </div>
          <input ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif" hidden onChange={(e) => upload(e.target.files?.[0])} />
        </div>
      </div>
      <StepFoot onSave={submit} onSkip={next} saving={saving} />
    </>
  );
}
