// The sea in the Atlas. Naturalists with cameras stay near the shore, so iNaturalist is almost silent over
// open water; the ocean's records come from research ships, trawls, plankton recorders, divers and tags,
// gathered by OBIS, the Ocean Biodiversity Information System (https://obis.org, UNESCO-IOC).
// Everything here runs in the reader's browser.
import { geoEquirectangular, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";
import land110 from "world-atlas/land-110m.json";
import type { Lang } from "@/i18n/config";

const LAND = feature(land110 as unknown as Topology, (land110 as unknown as Topology).objects.land as GeometryCollection);

// ——— land or sea: the coastline drawn once onto a hidden quarter-degree sheet ———
const W = 1440;
const H = 720;
let sheet: Uint8Array | null = null;

function landSheet(): Uint8Array {
  if (sheet) return sheet;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  const proj = geoEquirectangular().scale(W / (2 * Math.PI)).translate([W / 2, H / 2]);
  ctx.beginPath();
  geoPath(proj, ctx)(LAND);
  ctx.fillStyle = "#000";
  ctx.fill();
  const px = ctx.getImageData(0, 0, W, H).data;
  const out = new Uint8Array(W * H);
  for (let i = 0; i < out.length; i++) out[i] = px[i * 4 + 3] > 96 ? 1 : 0;
  return (sheet = out);
}

/** True where the map (1:110m coastline) shows water. Small islands are too small for it and read as sea. */
export function isSea(lon: number, lat: number): boolean {
  const s = landSheet();
  const x = Math.min(W - 1, Math.max(0, Math.floor(((((lon + 180) % 360) + 360) % 360 / 360) * W)));
  const y = Math.min(H - 1, Math.max(0, Math.floor(((90 - lat) / 180) * H)));
  return s[y * W + x] === 0;
}

/** For each point of a density layer (lon, lat, weight triples): 1 at sea, 0 on land. */
export function seaFlags(pts: Float32Array): Uint8Array {
  const out = new Uint8Array(pts.length / 3);
  for (let i = 0, k = 0; i < pts.length; i += 3, k++) out[k] = isSea(pts[i], pts[i + 1]) ? 1 : 0;
  return out;
}

// ——— what ocean surveys have recorded around a point ———
const RAD = Math.PI / 180;

/** A circle on the sphere as WKT, for the OBIS geometry filter. */
export function circleWkt(lon: number, lat: number, km: number, sides = 28): string {
  const d = km / 6371;
  const la1 = lat * RAD;
  const lo1 = lon * RAD;
  const ring: string[] = [];
  for (let i = 0; i <= sides; i++) {
    const b = (2 * Math.PI * (i % sides)) / sides;
    const la2 = Math.asin(Math.sin(la1) * Math.cos(d) + Math.cos(la1) * Math.sin(d) * Math.cos(b));
    const lo2 = lo1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(la1), Math.cos(d) - Math.sin(la1) * Math.sin(la2));
    // OBIS reads longitudes as plain numbers: keep the ring in one piece rather than wrapping at the date line
    ring.push(`${(lo2 / RAD).toFixed(3)} ${Math.max(-89.9, Math.min(89.9, la2 / RAD)).toFixed(3)}`);
  }
  return `POLYGON((${ring.join(",")}))`;
}

export interface SeaSpecies {
  sci: string;
  aphia: number; // WoRMS AphiaID
  records: number;
  group?: string; // class, else phylum
  iucn?: string;
  common?: string;
  img?: string;
}

interface ObisRow {
  scientificName: string;
  taxonID: number;
  taxonRank?: string;
  records: number;
  class?: string;
  phylum?: string;
  category?: string;
}

const PAGE = 150;

/**
 * Species recorded by ocean surveys within `km` of a point, most-recorded first.
 * `total` counts every kind of life OBIS lists there, including records named only to a genus or a class.
 */
export async function seaChecklist(o: { lon: number; lat: number; km: number; sci?: string; page: number; signal?: AbortSignal }): Promise<{ total: number; species: SeaSpecies[]; more: boolean }> {
  const u = new URL("https://api.obis.org/v3/checklist");
  u.searchParams.set("geometry", circleWkt(o.lon, o.lat, o.km));
  u.searchParams.set("size", String(PAGE));
  u.searchParams.set("skip", String((o.page - 1) * PAGE));
  if (o.sci) u.searchParams.set("scientificname", o.sci);
  const r = await fetch(u, { signal: o.signal });
  if (!r.ok) throw new Error(`OBIS ${r.status}`);
  const j = (await r.json()) as { total?: number; results?: ObisRow[] };
  const rows = j.results ?? [];
  return {
    total: j.total ?? 0,
    more: rows.length === PAGE,
    species: rows
      .filter((x) => x.taxonRank === "Species")
      .map((x) => ({ sci: x.scientificName, aphia: x.taxonID, records: x.records, group: x.class ?? x.phylum, iucn: x.category })),
  };
}

/**
 * A picture and a common name for scientific names, from Wikipedia in one call per fifty names
 * (the article a scientific name redirects to is usually titled with the common name).
 */
export async function wikiFaces(names: string[], lang: Lang, signal?: AbortSignal): Promise<Map<string, { common?: string; img?: string }>> {
  const out = new Map<string, { common?: string; img?: string }>();
  for (let i = 0; i < names.length; i += 50) {
    const batch = names.slice(i, i + 50);
    const u = `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&origin=*&redirects=1&prop=pageimages&piprop=thumbnail&pithumbsize=400&pilimit=50&titles=${encodeURIComponent(batch.join("|"))}`;
    try {
      const j = await (await fetch(u, { signal })).json();
      const to = new Map<string, string>();
      for (const n of j.query?.normalized ?? []) to.set(n.from, n.to);
      const red = new Map<string, string>();
      for (const n of j.query?.redirects ?? []) red.set(n.from, n.to);
      const pages = new Map<string, { thumbnail?: { source: string }; missing?: string }>();
      for (const p of Object.values(j.query?.pages ?? {}) as { title: string; thumbnail?: { source: string }; missing?: string }[]) pages.set(p.title, p);
      for (const name of batch) {
        const norm = to.get(name) ?? name;
        const title = red.get(norm) ?? norm;
        const p = pages.get(title);
        if (!p || p.missing !== undefined) continue;
        // the article a name redirects to is titled with the common name ("Sperm whale"),
        // unless it is only the genus's article ("Clausocalanus") or another scientific name of the same genus
        const common = title !== norm && title.split(" ")[0] !== name.split(" ")[0] ? title.replace(/ \(.*\)$/, "") : undefined;
        // some articles lead with a range map, a diagram or a conservation-status graphic: those are not a picture of the animal
        const src = p.thumbnail?.source;
        const img = src && !/\.svg|map|distribution|range|locat|status|areal|verbreitung/i.test(decodeURIComponent(src.split("/").pop() ?? "")) ? src : undefined;
        out.set(name, { common, img });
      }
    } catch (e) {
      if ((e as Error)?.name === "AbortError") throw e;
    }
  }
  return out;
}

/** The name of the sea at a point (Marine Regions gazetteer, Flanders Marine Institute). */
export async function seaNameAt(lat: number, lon: number, signal?: AbortSignal): Promise<{ name: string; sub?: string } | null> {
  try {
    const r = await fetch(`https://www.marineregions.org/rest/getGazetteerRecordsByLatLong.json/${lat.toFixed(3)}/${lon.toFixed(3)}/`, { signal });
    if (!r.ok) return null;
    const rows = (await r.json()) as { placeType: string; preferredGazetteerName: string }[];
    const of = (...types: string[]) => rows.filter((x) => types.includes(x.placeType)).map((x) => x.preferredGazetteerName);
    const iho = of("IHO Sea Area");
    const near = of("Reef", "Sea", "Gulf", "Bay", "Strait", "Channel", "Sound", "Lagoon", "Fjord");
    const name = near[0] ?? iho.find((n) => !/Ocean$/.test(n)) ?? iho[0] ?? of("Ocean")[0];
    if (!name) return null;
    const sub = [iho.find((n) => n !== name), of("Marine Region")[0]].filter(Boolean).join(" · ");
    return { name, sub: sub || undefined };
  } catch {
    return null;
  }
}
