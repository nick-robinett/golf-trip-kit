"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef } from "react";
import type { Map as MapLibreMap, Marker, StyleSpecification } from "maplibre-gl";
import type { Category, Place } from "@/lib/places";
import type { Origin } from "@/lib/settings";

const STYLE_URL = "https://tiles.openfreemap.org/styles/positron";

// Brand colours for the map.
const C = {
  ground: "#142a45",
  forest: "#172c44",
  park: "#1b3550",
  water: "#1c4060",
  building: "#203a55",
  golf: "#3f6b2f",
  cream: "#f2f5f8",
  accent: "#7cc6e8",
  fairway: "#a5d67c",
  ink: "#0c1726",
};

// Recolours the open base map so it matches the site: dark ground, forest, water, light roads.
function brandStyle(style: StyleSpecification): StyleSpecification {
  const layers = style.layers
    .filter((l) => !l.id.startsWith("boundary") && !l.id.startsWith("label_country") && l.id !== "label_state")
    .map((l) => {
      const layer = { ...l, paint: { ...(("paint" in l && l.paint) || {}) } } as typeof l & { paint: Record<string, unknown> };
      const id = l.id;
      // Colour by layer type so a fill never gets a line colour (MapLibre rejects that).
      const color = (c: string) => {
        if (l.type === "line") layer.paint["line-color"] = c;
        else if (l.type === "fill") layer.paint["fill-color"] = c;
      };
      if (id === "background") layer.paint["background-color"] = C.ground;
      else if (id === "landcover_wood") Object.assign(layer.paint, { "fill-color": C.forest, "fill-opacity": 1 });
      else if (id === "park") Object.assign(layer.paint, { "fill-color": C.park, "fill-opacity": 0.9 });
      else if (id === "water") layer.paint["fill-color"] = C.water;
      else if (id === "waterway") color(C.water);
      else if (id === "landuse_residential") Object.assign(layer.paint, { "fill-color": C.ground, "fill-opacity": 0.4 });
      else if (id === "building") Object.assign(layer.paint, { "fill-color": C.building, "fill-outline-color": C.building });
      else if (id.includes("casing")) color(C.ink);
      else if (id.startsWith("highway_motorway") || id.startsWith("tunnel_motorway")) color("rgba(124,198,232,0.75)");
      else if (id.startsWith("highway_major")) color("rgba(242,245,248,0.5)");
      else if (id.startsWith("highway_minor") || id === "highway_path" || id.startsWith("road")) color(l.type === "fill" ? C.building : "rgba(242,245,248,0.2)");
      else if (id.startsWith("railway") || id.startsWith("aeroway")) color(l.type === "fill" ? C.building : "rgba(242,245,248,0.25)");
      else if (l.type === "symbol") {
        Object.assign(layer.paint, { "text-color": "rgba(242,245,248,0.78)", "text-halo-color": C.ink, "text-halo-width": 1.4 });
      }
      return layer;
    });

  // Golf courses glow fairway green when the map data marks them.
  const golfFill = (source: string) => ({
    id: `trip-golf-${source}`,
    type: "fill" as const,
    source: "openmaptiles",
    "source-layer": source,
    filter: ["any", ["==", ["get", "subclass"], "golf_course"], ["==", ["get", "class"], "golf_course"]],
    paint: { "fill-color": C.golf, "fill-opacity": 0.55 },
  });
  const firstLine = layers.findIndex((l) => l.type === "line");
  layers.splice(firstLine, 0, golfFill("landcover") as never, golfFill("landuse") as never, golfFill("park") as never);
  return { ...style, layers };
}

function pinElement(p: Place, selected: boolean) {
  const el = document.createElement("button");
  el.type = "button";
  el.className = `pin pin-${p.cat}${selected ? " on" : ""}`;
  el.setAttribute("aria-label", `${p.name}, ${p.minutes} minutes`);
  if (p.cat === "golf") {
    el.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5v14" stroke="#0c1726" stroke-width="2.4" stroke-linecap="round"/><path d="M10 5.5l8 3-8 3z" fill="#0c1726"/></svg>`;
  }
  return el;
}

export default function AreaMap({
  origin: ORIGIN,
  places,
  selected,
  onSelect,
  focus,
}: {
  origin: Origin; // the house: drive times start here
  places: Place[];
  selected: string | null;
  onSelect: (name: string) => void;
  focus: { name: string; n: number } | null;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const markers = useRef<Marker[]>([]);
  const lib = useRef<typeof import("maplibre-gl") | null>(null);
  const ready = useRef(false);

  // Create the map once.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const maplibre = await import("maplibre-gl");
      // The worker is served from /public (copied on install) because the bundler can't resolve it.
      maplibre.setWorkerUrl("/maplibre-gl-worker.mjs");
      const style = brandStyle(await (await fetch(STYLE_URL)).json());
      if (cancelled || !box.current) return;
      lib.current = maplibre;
      map.current = new maplibre.Map({
        container: box.current,
        style,
        center: [ORIGIN.lon, ORIGIN.lat],
        zoom: 11,
        attributionControl: { compact: true },
        cooperativeGestures: true,
      });
      map.current.addControl(new maplibre.NavigationControl({ showCompass: false }), "top-right");

      const home = document.createElement("div");
      home.className = "pin-home";
      home.setAttribute("aria-label", ORIGIN.name);
      new maplibre.Marker({ element: home }).setLngLat([ORIGIN.lon, ORIGIN.lat]).addTo(map.current);

      map.current.on("load", () => {
        // Start with the credits collapsed to the small (i) button so they don't cover the map.
        box.current?.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show");
        ready.current = true;
        window.dispatchEvent(new Event("trip-map-ready"));
      });
    })();
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
    };
  }, []);

  // Redraw the pins and frame them whenever the category changes.
  useEffect(() => {
    const draw = () => {
      if (!map.current || !lib.current) return;
      markers.current.forEach((m) => m.remove());
      const inVillage = places.filter((p) => p.cat !== ("away" as Category));
      markers.current = places.map((p) => {
        const el = pinElement(p, p.name === selected);
        el.addEventListener("click", () => onSelect(p.name));
        return new lib.current!.Marker({ element: el }).setLngLat([p.lon, p.lat]).addTo(map.current!);
      });
      // Frame the nearby places; for the Airports filter, frame the airports and the nearby places together.
      const framed = inVillage.length ? inVillage : places;
      const pts = [...framed.map((p) => [p.lon, p.lat]), [ORIGIN.lon, ORIGIN.lat]];
      const lons = pts.map((p) => p[0]);
      const lats = pts.map((p) => p[1]);
      map.current.fitBounds(
        [[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]],
        { padding: 48, maxZoom: 13, duration: 600 }
      );
    };
    if (ready.current) draw();
    else window.addEventListener("trip-map-ready", draw, { once: true });
    return () => window.removeEventListener("trip-map-ready", draw);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [places]);

  // Highlight the selected pin.
  useEffect(() => {
    markers.current.forEach((m) => {
      const el = m.getElement();
      el.classList.toggle("on", el.getAttribute("aria-label")?.startsWith(`${selected},`) ?? false);
    });
  }, [selected]);

  // Fly to a place picked from the list.
  useEffect(() => {
    if (!focus || !map.current) return;
    const p = places.find((x) => x.name === focus.name);
    if (!p) return;
    if (p.cat === "away") {
      map.current.fitBounds(
        [[Math.min(p.lon, ORIGIN.lon), Math.min(p.lat, ORIGIN.lat)], [Math.max(p.lon, ORIGIN.lon), Math.max(p.lat, ORIGIN.lat)]],
        { padding: 60, duration: 900 }
      );
    } else {
      map.current.flyTo({ center: [p.lon, p.lat], zoom: 13.5, duration: 900 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);

  return <div ref={box} className="map" role="region" aria-label="Map of the area" />;
}
