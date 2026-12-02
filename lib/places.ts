// Places on the Area map, picked for a golf group: courses, food and drink, supplies and airports.
// ORIGIN is where you're staying; drive times are measured from there. Find coordinates by right-clicking
// a spot in Google Maps (or openstreetmap.org) and copying the numbers. The demo pins below are made up:
// replace them with your own (with none, the map just shows the house).
export type Category = "golf" | "food" | "supplies" | "away";
// An amenity is true only when the club lists it; false means "not listed", not "not there".
export type Course = { type: string; par: number; note: string; food: boolean; bar: boolean; range: boolean; green: boolean };
export type Place = { name: string; cat: Category; kind: string; lat: number; lon: number; minutes: number; miles: number; course?: Course };

export const ORIGIN = { name: "The house", address: "", lat: 39.7392, lon: -104.9903 };

export const PLACES: Place[] = [
  {
    name: "Demo Golf Club",
    cat: "golf",
    kind: "Championship · Par 72",
    lat: 39.7605,
    lon: -104.9601,
    minutes: 9,
    miles: 3.1,
    course: { type: "Championship", par: 72, note: "Replace with a real course near you", food: true, bar: true, range: true, green: true },
  },
  {
    name: "Demo Links",
    cat: "golf",
    kind: "Links · Par 70",
    lat: 39.7101,
    lon: -105.0302,
    minutes: 14,
    miles: 4.6,
    course: { type: "Links", par: 70, note: "Edit lib/places.ts to add yours", food: true, bar: false, range: true, green: true },
  },
  { name: "Demo Grill", cat: "food", kind: "Burgers and a big patio", lat: 39.7452, lon: -104.9802, minutes: 4, miles: 1.2 },
  { name: "Demo Market", cat: "supplies", kind: "Groceries and beer", lat: 39.7333, lon: -104.9751, minutes: 5, miles: 1.5 },
  { name: "Demo Airport", cat: "away", kind: "Most flights", lat: 39.8561, lon: -104.6737, minutes: 35, miles: 24 },
];
