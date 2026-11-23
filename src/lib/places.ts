// Finding places by name, and naming a point: shared by the Atlas, the rooms' "around a place" panels and the journal's forms.
// Photon (OpenStreetMap data) finds reefs, reserves, parks and villages; Open-Meteo's gazetteer fills in towns Photon ranks low.
import type { Lang } from "@/i18n/config";

export interface PlaceHit {
  label: string;
  sub: string;
  lon: number;
  lat: number;
  kind: string;
  country?: string;
  extent?: [number, number, number, number]; // w, n, e, s
  admin?: 0 | 10 | 20;
}

export const fmtCoord = (lon: number, lat: number) => `${Math.abs(lat).toFixed(3)}°${lat >= 0 ? "N" : "S"}, ${Math.abs(lon).toFixed(3)}°${lon >= 0 ? "E" : "W"}`;

/** "28.572, 34.537" or "28.572 34.537" typed straight into a place box. */
export function parseCoord(q: string): { lat: number; lon: number } | null {
  const m = q.match(/^\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*$/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lon = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}

// how far around a named point to look, by the kind of place it is
export function radiusFor(kind: string, extent?: PlaceHit["extent"]) {
  if (extent) {
    const [w, n, e, s] = extent;
    const km = Math.hypot((e - w) * 111 * Math.cos((((n + s) / 2) * Math.PI) / 180), (n - s) * 111) / 2;
    return Math.max(2, Math.min(200, Math.round(km)));
  }
  if (/village|hamlet|locality|neighbourhood|suburb|house|isolated/.test(kind)) return 5;
  if (/town/.test(kind)) return 10;
  if (/city/.test(kind)) return 25;
  return 10;
}

const ADMIN: Record<string, 0 | 10 | 20> = { country: 0, state: 10, county: 20, district: 20 };

/** A fetch that gives up: a hung geocoder must never hang a form. */
async function getJson(url: string, signal?: AbortSignal, ms = 8000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  const onAbort = () => ctl.abort();
  signal?.addEventListener("abort", onAbort);
  try {
    const r = await fetch(url, { signal: ctl.signal });
    if (!r.ok) throw new Error(String(r.status));
    return await r.json();
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}

export async function searchPlaces(q: string, signal: AbortSignal | undefined, lang: Lang, coordLabel: string, kinds: Record<string, string>): Promise<PlaceHit[]> {
  const coord = parseCoord(q);
  if (coord) return [{ label: fmtCoord(coord.lon, coord.lat), sub: coordLabel, lon: coord.lon, lat: coord.lat, kind: "point" }];
  const [photon, meteo] = await Promise.all([
    // streets, buildings, shops and amenities are never where someone went looking for wildlife
    getJson(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=8&lang=${lang === "es" ? "default" : "en"}&osm_tag=!highway&osm_tag=!building&osm_tag=!shop&osm_tag=!amenity`, signal).catch(() => ({ features: [] })),
    getJson(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=${lang}`, signal).catch(() => ({ results: [] })),
  ]);
  const hits: PlaceHit[] = [];
  for (const f of photon.features ?? []) {
    const p = f.properties ?? {};
    if (!p.name || !Array.isArray(f.geometry?.coordinates)) continue;
    // single points ("house") are kept when they are the kind of point a naturalist names: dive sites and viewpoints
    // are tourism=attraction, reefs and springs are natural=*
    if (p.osm_key === "amenity" || p.osm_key === "shop" || p.osm_key === "building" || p.osm_key === "highway") continue;
    if (p.osm_key === "tourism" && !/^(attraction|viewpoint|camp_site|picnic_site|zoo|aquarium|wilderness_hut|alpine_hut)$/.test(p.osm_value ?? "")) continue;
    if (p.type === "house" && !["place", "historic", "leisure", "tourism", "natural", "waterway", "boundary"].includes(p.osm_key)) continue;
    const kind = p.type === "other" || p.type === "house" ? p.osm_value : p.type;
    hits.push({
      label: p.name,
      sub: [kinds[kind] ?? kind?.replace(/_/g, " "), [p.county, p.state, p.country].filter((x: string) => x && x !== p.name).join(", ")].filter(Boolean).join(" · "),
      lon: f.geometry.coordinates[0],
      lat: f.geometry.coordinates[1],
      kind: kind ?? "place",
      country: p.countrycode,
      extent: p.extent,
      admin: ADMIN[p.type],
    });
  }
  for (const m of meteo.results ?? []) {
    if (hits.some((h) => (Math.abs(h.lat - m.latitude) < 0.05 && Math.abs(h.lon - m.longitude) < 0.05) || (h.label === m.name && h.country?.toUpperCase() === m.country_code && Math.abs(h.lat - m.latitude) < 3))) continue;
    const kind = m.feature_code?.startsWith("PPL") ? (m.population > 100000 ? "city" : m.population > 10000 ? "town" : "village") : m.feature_code === "PCLI" ? "country" : "place";
    hits.push({
      label: m.name,
      sub: [kinds[kind] ?? kind, [m.admin2, m.admin1, m.country].filter(Boolean).join(", ")].join(" · "),
      lon: m.longitude,
      lat: m.latitude,
      kind,
      country: m.country_code,
      admin: kind === "country" ? 0 : undefined,
    });
  }
  return hits.slice(0, 10);
}

/** A name for a point, in the reader's language; "" when nothing answers (offline, open sea with no named feature). */
export async function reverseName(lat: number, lon: number, lang: Lang): Promise<string> {
  try {
    const j = await getJson(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=${lang}`, undefined, 6000);
    const name = [j.locality || j.city, j.principalSubdivision, j.countryName].filter(Boolean).join(", ");
    if (name) return name;
  } catch {}
  try {
    const j = await getJson(`https://photon.komoot.io/reverse?lat=${lat}&lon=${lon}&lang=${lang === "es" ? "default" : "en"}`, undefined, 6000);
    const p = j?.features?.[0]?.properties;
    if (p) return [p.name ?? p.city ?? p.county, p.state, p.country].filter((x: string, i: number, a: string[]) => x && a.indexOf(x) === i).join(", ");
  } catch {}
  return "";
}

/** Great-circle distance in km. */
export function km(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const R = 6371;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}
