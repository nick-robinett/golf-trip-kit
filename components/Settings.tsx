"use client";

import { createContext, useContext } from "react";
import { DEFAULT_SETTINGS, cap, type TripSettings } from "@/lib/settings";

// The trip setup, read once on the server (app/layout.tsx) and handed to every page and component.
const SettingsContext = createContext<TripSettings>(DEFAULT_SETTINGS);

export function SettingsProvider({ value, children }: { value: TripSettings; children: React.ReactNode }) {
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const s = useContext(SettingsContext);
  // The organizer's and the house's names at the start of a sentence ("The organizer will confirm it").
  return { ...s, ORGANIZER: cap(s.site.organizer), HOUSE: cap(s.site.house) };
}
