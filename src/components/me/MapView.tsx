"use client";

import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import { feature } from "topojson-client"; // small, and needed exactly when there is no network to fetch it with
import type { Map as LMap, Marker, LayerGroup, Circle, GeoJSON as LGeoJSON } from "leaflet";

export interface MapPoint {
  lat: number;
  lon: number;
  title: string;
  sub?: string;
  img?: string | null;
  href?: string;
  tone?: string;
}

// OpenStreetMap's own tiles ask only for attribution and a Referer (which browsers send). CARTO's basemaps, used before,
// now answer every tile with an "API key required" placeholder. Another provider can be set without touching code.
const TILES = process.env.NEXT_PUBLIC_MAP_TILES || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTRIB = process.env.NEXT_PUBLIC_MAP_ATTRIBUTION || '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

type L = typeof import("leaflet");

/** Fetch the map's own code and coastlines ahead of need, so a map can open later with no signal. */
export const preloadMap = () => Promise.all([import("leaflet"), fetch("/offline/land-50m.json")]).catch(() => {});

/**
 * A map of finds (each pin a little photograph), or, with `pick`, a single draggable pin for choosing where something was seen.
 * With `circle` it also draws the area being searched. When the tiles cannot be had (no signal, a blocked tile server)
 * it draws the world's coastlines from a file the library carries itself, so pins always have a map under them.
 */
export default function MapView({
  points = NONE,
  pick,
  onPick,
  circle,
  height = 420,
  className = "",
}: {
  points?: MapPoint[];
  pick?: { lat: number; lon: number } | null;
  onPick?: (p: { lat: number; lon: number }) => void;
  circle?: { lat: number; lon: number; radius: number } | null;
  height?: number;
  className?: string;
}) {
  const el = useRef<HTMLDivElement>(null);
  const lib = useRef<L | null>(null);
  const map = useRef<LMap | null>(null);
  const layer = useRef<LayerGroup | null>(null);
  const pin = useRef<Marker | null>(null);
  const ring = useRef<Circle | null>(null);
  const land = useRef<LGeoJSON | "loading" | null>(null);
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;
  const [ready, setReady] = useState(false);
  const [offlineMap, setOfflineMap] = useState(false);
  const [broken, setBroken] = useState(false);

  // leaflet touches window, so it loads only in the browser
  useEffect(() => {
    let dead = false;
    let ro: ResizeObserver | null = null;
    import("leaflet").then((mod) => {
      const L = ((mod as unknown as { default?: L }).default ?? mod) as L;
      if (dead || !el.current || map.current) return;
      lib.current = L;
      const m = L.map(el.current, { worldCopyJump: true, scrollWheelZoom: false, attributionControl: true }).setView([20, 0], 2);
      m.createPane("land").style.zIndex = "150"; // under the tile pane (200): tiles cover it whenever they load
      // asked for with CORS, so the service worker may read and keep the tiles a reader has looked at
      const tiles = L.tileLayer(TILES, { attribution: ATTRIB, maxZoom: 19, className: "nl-tiles", crossOrigin: true }).addTo(m);
      let failing = navigator.onLine === false; // tiles are not arriving right now
      const coast = () => {
        if (land.current || dead) return;
        land.current = "loading";
        fetch("/offline/land-50m.json")
          .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
          .then((topo) => {
            if (dead || !map.current) return;
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const geo = feature(topo, topo.objects.land) as any;
            land.current = L.geoJSON(geo, { pane: "land", interactive: false, style: { color: "#8b8a72", weight: 1, fillColor: "#efe8d3", fillOpacity: 1 } }).addTo(map.current);
            // one tile that failed while the rest loaded is not "no map"
            if (failing) setOfflineMap(true);
          })
          .catch(() => {
            land.current = null;
          });
      };
      tiles.on("tileerror", () => {
        failing = true;
        coast();
        if (land.current && land.current !== "loading") setOfflineMap(true);
      });
      tiles.on("tileload", () => {
        failing = false;
        setOfflineMap(false);
      });
      if (navigator.onLine === false) coast();
      m.on("focus", () => m.scrollWheelZoom.enable());
      m.on("blur", () => m.scrollWheelZoom.disable());
      layer.current = L.layerGroup().addTo(m);
      m.on("click", (e) => onPickRef.current?.({ lat: +e.latlng.lat.toFixed(4), lon: +e.latlng.lng.toFixed(4) }));
      // a map made inside a panel that opens or resizes afterwards must be told its real size, or its tiles stay grey
      if (typeof ResizeObserver !== "undefined") {
        ro = new ResizeObserver(() => map.current?.invalidateSize());
        ro.observe(el.current);
      }
      map.current = m;
      setReady(true);
    }).catch(() => !dead && setBroken(true)); // the map's code could not be fetched (no signal, never loaded here)
    return () => {
      dead = true;
      setReady(false);
      ro?.disconnect();
      map.current?.remove();
      map.current = null;
      layer.current = null;
      pin.current = null;
      ring.current = null;
      land.current = null;
    };
  }, []);

  // the pins: redrawn (and the view refitted) only when the finds themselves change, not on every render of the page
  const pointsKey = points.map((p) => `${p.lat},${p.lon},${p.title},${p.img ?? ""}`).join("|");
  useEffect(() => {
    const L = lib.current;
    const m = map.current;
    if (!ready || !L || !m || !layer.current) return;
    layer.current.clearLayers();
    for (const p of points) {
      const icon = L.divIcon({
        className: "",
        iconSize: [34, 34],
        iconAnchor: [17, 17],
        html: `<div style="width:34px;height:34px;border-radius:50%;overflow:hidden;border:2px solid ${esc(p.tone ?? "#2e4a32")};background:#d8ceb4;box-shadow:0 2px 6px #0005">${
          p.img ? `<img src="${esc(p.img)}" alt="" style="width:100%;height:100%;object-fit:cover;display:block"/>` : ""
        }</div>`,
      });
      const mk = L.marker([p.lat, p.lon], { icon }).addTo(layer.current);
      const title = p.href ? `<a href="${esc(p.href)}" style="color:#2e4a32">${esc(p.title)}</a>` : esc(p.title);
      mk.bindPopup(
        `<div style="font-family:Georgia,serif;min-width:140px">${p.img ? `<img src="${esc(p.img)}" alt="" style="width:100%;height:96px;object-fit:cover;margin-bottom:6px"/>` : ""}<strong>${title}</strong>${
          p.sub ? `<div style="font-size:12px;color:#45463a">${esc(p.sub)}</div>` : ""
        }</div>`
      );
    }
    if (points.length) m.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lon] as [number, number])).pad(0.2), { maxZoom: 12 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, pointsKey]);

  // the pin being placed
  const pickLat = pick?.lat;
  const pickLon = pick?.lon;
  const picking = pick !== undefined;
  const hasCircle = !!circle;
  useEffect(() => {
    const L = lib.current;
    const m = map.current;
    if (!ready || !L || !m || !picking) return;
    if (pickLat == null || pickLon == null) {
      pin.current?.remove();
      pin.current = null;
      return;
    }
    if (!pin.current) {
      pin.current = L.marker([pickLat, pickLon], {
        draggable: !!onPickRef.current, // a pin that only shows where something is must not wander off
        icon: L.divIcon({ className: "", iconSize: [26, 26], iconAnchor: [13, 26], html: '<div style="width:26px;height:26px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:#a4472b;border:2px solid #f4efe2;box-shadow:0 2px 6px #0006"></div>' }),
      }).addTo(m);
      pin.current.on("dragend", () => {
        const ll = pin.current!.getLatLng();
        onPickRef.current?.({ lat: +ll.lat.toFixed(4), lon: +ll.lng.toFixed(4) });
      });
    } else pin.current.setLatLng([pickLat, pickLon]);
    // bring the pin into view without undoing a zoom the reader chose (when a search circle is drawn, it frames the view)
    if (hasCircle) return;
    if (!points.length && !m.getBounds().pad(-0.15).contains([pickLat, pickLon])) m.setView([pickLat, pickLon], Math.max(m.getZoom(), 12));
    else if (!points.length && m.getZoom() < 6) m.setView([pickLat, pickLon], 12);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, picking, pickLat, pickLon]);

  // the circle being searched
  const cLat = circle?.lat;
  const cLon = circle?.lon;
  const cRad = circle?.radius;
  useEffect(() => {
    const L = lib.current;
    const m = map.current;
    if (!ready || !L || !m) return;
    ring.current?.remove();
    ring.current = null;
    if (cLat == null || cLon == null || !cRad) return;
    ring.current = L.circle([cLat, cLon], { radius: cRad * 1000, color: "#2e4a32", weight: 1.5, dashArray: "5 5", fillColor: "#2e4a32", fillOpacity: 0.06, interactive: false }).addTo(m);
    m.fitBounds(ring.current.getBounds().pad(0.08));
  }, [ready, cLat, cLon, cRad]);

  return (
    <div className={`relative z-0 ${className}`}>
      <div ref={el} style={{ height }} className="w-full border border-ink/60 bg-[#cfdcd8]" />
      {broken && (
        <p className="absolute inset-0 z-[500] flex items-center justify-center px-4 text-center text-sm text-ink-2 pointer-events-none">
          {typeof document !== "undefined" && document.documentElement.lang === "es" ? "El mapa no se pudo cargar sin cobertura." : "The map could not be loaded with no signal."}
        </p>
      )}
      {offlineMap && (
        <p className="absolute left-2 bottom-2 z-[500] bg-paper/90 border rule px-2 py-0.5 text-[0.7rem] text-ink-2 pointer-events-none">
          {typeof document !== "undefined" && document.documentElement.lang === "es" ? "Sin teselas: solo costas" : "No map tiles: coastlines only"}
        </p>
      )}
    </div>
  );
}

const NONE: MapPoint[] = [];
