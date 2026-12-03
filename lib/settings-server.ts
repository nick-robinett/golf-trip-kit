// Reads the trip setup on the server, so pages are built with the right names already in them
// (no flash of placeholder text). Pages refresh from the database about once a minute.
import { TRIP_SLUG } from "@/lib/board";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/env";
import { mergeSettings, type TripSettings } from "@/lib/settings";

export const SETTINGS_REFRESH_SECONDS = 60;

export async function fetchSettings(): Promise<TripSettings> {
  const url = SUPABASE_URL;
  const key = SUPABASE_KEY;
  if (!url || !key) return mergeSettings(null);
  try {
    const res = await fetch(`${url}/rest/v1/rpc/get_settings`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_slug: TRIP_SLUG }),
      next: { revalidate: SETTINGS_REFRESH_SECONDS },
    });
    if (!res.ok) return mergeSettings(null);
    return mergeSettings(await res.json());
  } catch {
    // Database not set up yet, or offline: the site still works with the defaults.
    return mergeSettings(null);
  }
}
