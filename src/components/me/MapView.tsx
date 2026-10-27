"use client";

import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";
import type { Map as LMap, Marker, LayerGroup } from "leaflet";

export interface MapPoint {
  lat: number;
  lon: number;
  title: string;
  sub?: string;
  img?: string | null;
  href?: string;
  tone?: string;
}

const TILES = "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png";
const ATTRIB = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>';
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/**
 * A map of finds (each pin a little photograph), or, with `pick`, a single draggable pin for choosing where something was seen.
 */
export default function MapView({
  points = [],
  pick,
  onPick,
  height = 420,
  className = "",
}: {
  points?: MapPoint[];
  pick?: { lat: number; lon: number } | null;
  onPick?: (p: { lat: number; lon: number }) => void;
  height?: number;
  className?: string;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<LMap | null>(null);
  const layer = useRef<LayerGroup | null>(null);
  const pin = useRef<Marker | null>(null);
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;

  // leaflet touches window, so it loads only in the browser
  useEffect(() => {
    let dead = false;
    import("leaflet").then((L) => {
      if (dead || !el.current || map.current) return;
      const m = L.map(el.current, { worldCopyJump: true, scrollWheelZoom: false, attributionControl: true }).setView([20, 0], 2);
      L.tileLayer(TILES, { attribution: ATTRIB, subdomains: "abcd", maxZoom: 19 }).addTo(m);
      m.on("focus", () => m.scrollWheelZoom.enable());
      m.on("blur", () => m.scrollWheelZoom.disable());
      layer.current = L.layerGroup().addTo(m);
      if (onPickRef.current) m.on("click", (e) => onPickRef.current?.({ lat: +e.latlng.lat.toFixed(4), lon: +e.latlng.lng.toFixed(4) }));
      map.current = m;
      draw(L);
    });
    return () => {
      dead = true;
      map.current?.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const draw = (L: typeof import("leaflet")) => {
    const m = map.current;
    if (!m || !layer.current) return;
    layer.current.clearLayers();
    const icon = (p: MapPoint) =>
      L.divIcon({
        className: "",
        iconSize: [34, 34],
        iconAnchor: [17, 17],
        html: `<div style="width:34px;height:34px;border-radius:50%;border:2px solid ${p.tone ?? "#2e4a32"};background:#d8ceb4 ${p.img ? `url('${esc(p.img)}') center/cover` : ""};box-shadow:0 2px 6px #0005"></div>`,
      });
    for (const p of points) {
      const mk = L.marker([p.lat, p.lon], { icon: icon(p) }).addTo(layer.current);
      const title = p.href ? `<a href="${esc(p.href)}" style="color:#2e4a32">${esc(p.title)}</a>` : esc(p.title);
      mk.bindPopup(`<div style="font-family:Georgia,serif;min-width:140px">${p.img ? `<img src="${esc(p.img)}" style="width:100%;height:96px;object-fit:cover;margin-bottom:6px"/>` : ""}<strong>${title}</strong>${p.sub ? `<div style="font-size:12px;color:#45463a">${esc(p.sub)}</div>` : ""}</div>`);
    }
    if (points.length) {
      const b = L.latLngBounds(points.map((p) => [p.lat, p.lon] as [number, number]));
      m.fitBounds(b.pad(0.2), { maxZoom: 12 });
    }
    if (pick !== undefined) {
      if (pick) {
        if (!pin.current) {
          pin.current = L.marker([pick.lat, pick.lon], {
            draggable: true,
            icon: L.divIcon({ className: "", iconSize: [26, 26], iconAnchor: [13, 26], html: '<div style="width:26px;height:26px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:#a4472b;border:2px solid #f4efe2;box-shadow:0 2px 6px #0006"></div>' }),
          }).addTo(m);
          pin.current.on("dragend", () => {
            const ll = pin.current!.getLatLng();
            onPickRef.current?.({ lat: +ll.lat.toFixed(4), lon: +ll.lng.toFixed(4) });
          });
        } else pin.current.setLatLng([pick.lat, pick.lon]);
        if (!points.length) m.setView([pick.lat, pick.lon], Math.max(m.getZoom(), 13));
      } else if (pin.current) {
        pin.current.remove();
        pin.current = null;
      }
    }
  };

  useEffect(() => {
    if (map.current) import("leaflet").then(draw);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, pick?.lat, pick?.lon]);

  return <div ref={el} style={{ height }} className={`w-full border border-ink/60 bg-paper-3 z-0 ${className}`} />;
}
