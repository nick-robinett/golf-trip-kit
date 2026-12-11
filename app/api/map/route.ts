import { revalidatePath } from "next/cache";
import { TRIP_SLUG } from "@/lib/board";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/env";
import { mergeSettings } from "@/lib/settings";
import { estimateDrive } from "@/lib/setup";
import type { Place } from "@/lib/places";

// Builds the Area map by itself, so nobody types coordinates. Called after the organizer saves something the
// map depends on (the trip's place, the scorecards or schedule, the booked house). It finds:
//   the center: the booked house's address, or else the destination ("Scottsdale, Arizona")
//   a pin for each course named in the scorecards or the schedule, searched near that center
//   the nearest big airport
// using OpenStreetMap's free search (Nominatim, about one lookup a second, as its rules ask). Drive times are
// rough estimates. Food and store pins someone added before are kept. Organizer only (their sign-in token).

const NOMINATIM = "https://nominatim.openstreetmap.org/search";
const AGENT = "golf-trip-kit (+https://github.com/nick-robinett/golf-trip-kit)";
const PLACEHOLDER = /^(course to be confirmed|practice course|new course|tbd|tba|)$/i; // starter names, not real places
type Spot = { lat: number; lon: number; label: string };

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
let last = 0;
async function find(q: string, near?: { lat: number; lon: number }, span = 0.6): Promise<Spot | null> {
  const wait = last + 1100 - Date.now();
  if (wait > 0) await pause(wait);
  last = Date.now();
  const p = new URLSearchParams({ format: "jsonv2", limit: "1", q });
  if (near) {
    p.set("viewbox", [near.lon - span, near.lat + span, near.lon + span, near.lat - span].join(","));
    p.set("bounded", "1");
  }
  try {
    const res = await fetch(`${NOMINATIM}?${p}`, { headers: { "User-Agent": AGENT, Accept: "application/json" }, cache: "no-store" });
    if (!res.ok) return null;
    const hit = (await res.json())[0];
    return hit ? { lat: Number(hit.lat), lon: Number(hit.lon), label: String(hit.display_name ?? "") } : null;
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!SUPABASE_URL || !SUPABASE_KEY || !token) return Response.json({ ok: false }, { status: 401 });
  const headers = { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

  const admin = await fetch(`${SUPABASE_URL}/rest/v1/rpc/is_admin`, { method: "POST", headers, body: "{}", cache: "no-store" });
  if (!admin.ok || (await admin.json()) !== true) return Response.json({ ok: false }, { status: 403 });

  const rows = await fetch(`${SUPABASE_URL}/rest/v1/trips?slug=eq.${TRIP_SLUG}&select=id,settings,house,house_booked_at`, { headers, cache: "no-store" });
  const trip = rows.ok ? ((await rows.json()) as { id: string; settings: Record<string, unknown> | null; house: { name?: string; address?: string } | null; house_booked_at: string | null }[])[0] : null;
  if (!trip) return Response.json({ ok: false, error: "Couldn't load the trip." }, { status: 500 });
  const raw = trip.settings ?? {};
  const s = mergeSettings(raw);

  // The center: the booked house if there's an address, else the destination once it's been named.
  const house = trip.house?.address?.trim() ? trip.house : null;
  const place = "site" in raw ? s.site.place.trim() : "";
  const center = house ? await find(house.address!) : null;
  const where = center ?? (place ? await find(place) : null);
  if (!where) return Response.json({ ok: false, error: "Add where you're going first." });
  const origin = {
    name: center ? house!.name?.trim() || "The house" : place,
    address: center ? house!.address!.trim() : "",
    lat: where.lat, lon: where.lon,
  };

  // Courses: the scorecards' names (once saved) plus any course named in the schedule.
  const names = [
    ...("courses" in raw ? s.courses.map((c) => ({ name: c.name, card: c })) : []),
    ...("rounds" in raw ? s.rounds.map((r) => ({ name: r.course, card: null })) : []),
  ].filter((c) => !PLACEHOLDER.test(c.name.trim()));
  const seen = new Set<string>();
  const courses = names.filter((c) => { const k = c.name.trim().toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 8);

  const found: Place[] = [];
  const missing: string[] = [];
  for (const c of courses) {
    const hit = (await find(c.name, where)) ?? (await find(`${c.name}, ${place}`));
    if (!hit) { missing.push(c.name); continue; }
    const par = c.card?.par ?? 72;
    found.push({
      name: c.name.trim(), cat: "golf", kind: c.card?.kind || `Par ${par}`, lat: hit.lat, lon: hit.lon, ...estimateDrive(where, hit),
      // Amenities aren't known from a search, so they show as "not listed" rather than guessed.
      course: { type: c.card?.kind || "Golf course", par, note: "", food: false, bar: false, range: false, green: false },
    });
  }
  const airport = await find("international airport", where, 1.2);
  if (airport) {
    found.push({ name: airport.label.split(",")[0], cat: "away", kind: "Nearest big airport", lat: airport.lat, lon: airport.lon, ...estimateDrive(where, airport) });
  }
  // Keep food and store pins someone added by hand before (never the starter demo pins).
  const kept = ("places" in raw ? s.places : []).filter((p) => (p.cat === "food" || p.cat === "supplies") && !p.name.startsWith("Demo "))
    .map((p) => ({ ...p, ...estimateDrive(where, p) }));

  // Re-read just before writing, so a step saved while this was searching isn't lost.
  const now = await fetch(`${SUPABASE_URL}/rest/v1/trips?id=eq.${trip.id}&select=settings`, { headers, cache: "no-store" });
  const latest = now.ok ? ((await now.json()) as { settings: Record<string, unknown> | null }[])[0]?.settings ?? raw : raw;
  const settings = { ...latest, origin, places: [...found, ...kept] };
  const save = await fetch(`${SUPABASE_URL}/rest/v1/trips?id=eq.${trip.id}`, { method: "PATCH", headers, body: JSON.stringify({ settings }) });
  if (!save.ok) return Response.json({ ok: false, error: "Couldn't save the map." }, { status: 500 });
  revalidatePath("/", "layout");
  return Response.json({ ok: true, center: origin.name, courses: found.filter((p) => p.cat === "golf").map((p) => p.name), missing });
}
