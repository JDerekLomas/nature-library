"use client";

// "What lives around this place?" for every room: the species naturalists have recorded within a radius of a point,
// by group, most-recorded first (iNaturalist). Answers are kept on the device, so a place looked up with signal
// can be opened again without it, and a downloaded field pack answers for anywhere inside its circle.
import { toHit, type TaxonHit } from "@/lib/me/taxa";
import { INAT_LOCALE, type Lang } from "@/i18n/config";
import { idb, keep, kept, isOffline } from "@/lib/offline/db";
import { km } from "@/lib/places";

// iNaturalist taxon ids, each checked against /v1/taxa. Fishes are asked for by taxon, never by "iconic taxon":
// sharks and rays are filed under Animalia there, and a reef list without its stingrays is wrong.
export const NEAR_GROUPS = {
  birds: [3],
  mammals: [40151],
  reptiles: [26036],
  amphibians: [20978],
  fishes: [47178, 196614, 85497, 797045], // ray-finned, cartilaginous, lobe-finned and jawless fishes
  sharks: [196614], // sharks, rays and chimaeras
  cnidarians: [47534], // corals, anemones, jellyfish
  molluscs: [47115],
  seaMolluscs: [47115], // nudibranchs, octopus, shells: land snails and slugs left out (see NEAR_WITHOUT)
  crustaceans: [85493],
  echinoderms: [47549],
  sponges: [48824],
  insects: [47158],
  // what a child finds under a log: insects, spiders, snails and slugs, woodlice, worms, centipedes and millipedes
  minibeasts: [47158, 47119, 47115, 85493, 47491, 49556, 47735],
  butterflies: [47157],
  dragonflies: [47792],
  arachnids: [47119],
  plants: [47126],
  trees: [47124, 136329], // dicots and conifers: where nearly all trees sit
  fungi: [47170],
} as const satisfies Record<string, readonly number[]>;

// a circle round a shore dive takes in the land: keep garden snails and woodlice out of the sea life
const NEAR_WITHOUT: Partial<Record<keyof typeof NEAR_GROUPS, readonly number[]>> = {
  seaMolluscs: [47485],
  crustaceans: [84718],
};

export type NearGroup = keyof typeof NEAR_GROUPS;

/** Everything a field pack downloaded from the Offline page holds: every group any room shows. */
export const PACK_GROUPS = Object.keys(NEAR_GROUPS) as (keyof typeof NEAR_GROUPS)[];

/** The groups each room offers, first one shown first. */
export const ROOM_GROUPS = {
  aviary: ["birds"],
  aquarium: ["fishes", "sharks", "cnidarians", "seaMolluscs", "crustaceans", "echinoderms", "sponges", "reptiles", "mammals"],
  bestiary: ["mammals", "reptiles", "amphibians", "fishes", "insects", "butterflies", "dragonflies", "arachnids", "molluscs"],
  herbarium: ["plants", "trees", "fungi"],
  dive: ["fishes", "sharks", "cnidarians", "seaMolluscs", "crustaceans", "echinoderms", "sponges", "reptiles", "mammals"],
  outing: ["birds"],
  // a lesson names its own groups (LifeNear's `groups`); this is what a school sees when it names none
  school: ["birds", "plants", "trees", "insects", "butterflies", "mammals", "fungi"],
  all: ["birds", "mammals", "reptiles", "amphibians", "fishes", "insects", "arachnids", "molluscs", "cnidarians", "plants", "fungi"],
} as const satisfies Record<string, readonly NearGroup[]>;

export interface NearSpecies extends TaxonHit {
  /** research-grade and needs-ID records of it inside the circle */
  count: number;
}

export interface NearQuery {
  lat: number;
  lon: number;
  radius: number; // km
  group: NearGroup;
  /** 1–12: only records from this calendar month, in any year */
  month?: number;
  lang: Lang;
}

export interface NearAnswer {
  species: NearSpecies[];
  /** how many species the circle holds in all (the list is the top of it) */
  total: number;
  at: number;
  /** "live" from the network just now; "kept" from this device; "pack" from a downloaded field pack */
  from: "live" | "kept" | "pack";
  packLabel?: string;
}

export interface FieldPack {
  id: string;
  label: string;
  lat: number;
  lon: number;
  radius: number;
  lang: Lang;
  at: number;
  groups: Partial<Record<NearGroup, { species: NearSpecies[]; total: number }>>;
}

const PER_PAGE = 60;
const FRESH = 6 * 3600 * 1000;

const keyOf = (q: NearQuery) => `near:${q.lang}:${q.group}:${q.lat.toFixed(2)},${q.lon.toFixed(2)}:${q.radius}:${q.month ?? 0}`;

export function nearUrl(q: NearQuery, perPage = PER_PAGE) {
  const u = new URL("https://api.inaturalist.org/v1/observations/species_counts");
  u.searchParams.set("lat", q.lat.toFixed(4));
  u.searchParams.set("lng", q.lon.toFixed(4));
  u.searchParams.set("radius", String(q.radius));
  u.searchParams.set("taxon_id", NEAR_GROUPS[q.group].join(","));
  const without = NEAR_WITHOUT[q.group];
  if (without) u.searchParams.set("without_taxon_id", without.join(","));
  u.searchParams.set("verifiable", "true");
  u.searchParams.set("per_page", String(perPage));
  u.searchParams.set("locale", INAT_LOCALE[q.lang]);
  if (q.month) u.searchParams.set("month", String(q.month));
  return u.toString();
}

async function fetchNear(q: NearQuery, signal?: AbortSignal, perPage = PER_PAGE): Promise<{ species: NearSpecies[]; total: number }> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15000);
  const onAbort = () => ctl.abort();
  signal?.addEventListener("abort", onAbort);
  try {
    const r = await fetch(nearUrl(q, perPage), { signal: ctl.signal });
    if (!r.ok) throw new Error(`iNaturalist ${r.status}`);
    const j = await r.json();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const species = (j.results ?? []).filter((x: any) => x?.taxon?.id).map((x: any) => ({ ...toHit(x.taxon), count: x.count as number }));
    return { species, total: j.total_results ?? species.length };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}

/** The pack whose circle holds this point (the nearest centre, if several do). */
export async function packAt(p: { lat: number; lon: number }, lang?: Lang): Promise<FieldPack | null> {
  try {
    const packs = await idb.all<FieldPack>("packs");
    const inside = packs.map((k) => ({ k, d: km(p, k) })).filter(({ k, d }) => d <= k.radius + 2);
    inside.sort((a, b) => Number(b.k.lang === lang) - Number(a.k.lang === lang) || a.d - b.d);
    return inside[0]?.k ?? null;
  } catch {
    return null;
  }
}

/**
 * Species of one group recorded around a point. With signal it asks iNaturalist (and keeps the answer);
 * without, it answers from what the device has kept or from a downloaded field pack, and says so.
 */
export async function lifeNear(q: NearQuery, signal?: AbortSignal): Promise<NearAnswer> {
  const key = keyOf(q);
  const had = await kept<{ species: NearSpecies[]; total: number }>(key);
  if (had && (Date.now() - had.at < FRESH || isOffline())) return { ...had.value, at: had.at, from: "kept" };
  try {
    if (isOffline()) throw new Error("offline");
    const live = await fetchNear(q, signal);
    keep(key, live);
    return { ...live, at: Date.now(), from: "live" };
  } catch (e) {
    if ((e as Error)?.name === "AbortError" && signal?.aborted) throw e;
    if (had) return { ...had.value, at: had.at, from: "kept" };
    // a pack holds whole-year lists; better the whole year's birds than nothing when a month was asked for
    const pack = await packAt(q, q.lang);
    const g = pack?.groups[q.group];
    if (pack && g) return { ...g, at: pack.at, from: "pack", packLabel: pack.label };
    throw e;
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Download a field pack: the species lists for a place (every group asked for), with their thumbnails warmed into the
 * browser's cache so the cards show a picture with no signal. Progress runs 0–1.
 */
export async function downloadPack(
  place: { label: string; lat: number; lon: number; radius: number },
  groups: readonly NearGroup[],
  lang: Lang,
  onProgress?: (done: number) => void
): Promise<FieldPack> {
  const id = `${place.lat.toFixed(3)},${place.lon.toFixed(3)},${place.radius}`;
  // the same place saved from another room (birds from the Aviary, fishes from the Aquarium) is one pack: add to it
  const had = await idb.get<FieldPack>("packs", id).catch(() => undefined);
  const pack: FieldPack = { id, ...place, lang, at: Date.now(), groups: had && had.lang === lang ? { ...had.groups } : {} };
  const steps = groups.length * 2;
  let step = 0;
  for (const group of groups) {
    const q: NearQuery = { lat: place.lat, lon: place.lon, radius: place.radius, group, lang };
    // 200 per group: the long tail a diver or birder will actually meet, at one request per group
    const res = await fetchNear(q, undefined, 200);
    pack.groups[group] = res;
    keep(keyOf(q), { species: res.species.slice(0, PER_PAGE), total: res.total });
    onProgress?.(++step / steps);
    await sleep(350); // stay well inside iNaturalist's request budget
  }
  await idb.put("packs", pack);
  // pictures last: the lists are already safe if the connection drops here
  for (const group of groups) {
    const imgs = (pack.groups[group]?.species ?? []).map((s) => s.img).filter((x): x is string => !!x);
    await warmImages(imgs);
    onProgress?.(++step / steps);
  }
  return pack;
}

/**
 * Keep a field pack's pictures on the device. The service worker holds them in a cache of their own, which ordinary
 * browsing cannot push out; where there is no worker (a browser without one, or development) they are simply fetched.
 */
export async function warmImages(urls: string[]) {
  const sw = typeof navigator !== "undefined" ? navigator.serviceWorker?.controller : null;
  if (sw) {
    const done = await new Promise<boolean>((res) => {
      const ch = new MessageChannel();
      ch.port1.onmessage = () => res(true);
      sw.postMessage({ type: "keep-images", urls: [...new Set(urls)] }, [ch.port2]);
      setTimeout(() => res(false), 120000);
    });
    if (done) return;
  }
  const queue = [...new Set(urls)];
  const worker = async () => {
    for (let u = queue.pop(); u; u = queue.pop()) {
      try {
        await fetch(u, { mode: "cors", credentials: "omit" });
      } catch {}
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
}

export const listPacks = () => idb.all<FieldPack>("packs").then((p) => p.sort((a, b) => b.at - a.at)).catch(() => [] as FieldPack[]);
export async function deletePack(id: string) {
  const all = await listPacks();
  const gone = all.find((p) => p.id === id);
  await idb.del("packs", id);
  if (!gone) return;
  // its pictures go too, except those another pack still shows
  const imgs = (p: FieldPack) => Object.values(p.groups).flatMap((g) => (g?.species ?? []).map((s) => s.img).filter((x): x is string => !!x));
  const still = new Set(all.filter((p) => p.id !== id).flatMap(imgs));
  navigator.serviceWorker?.controller?.postMessage({ type: "drop-images", urls: imgs(gone).filter((u) => !still.has(u)) });
}

/** Every species in the reader's packs matching a typed name: the species search when there is no signal. */
export async function searchPacks(q: string, iconicGroup?: string): Promise<TaxonHit[]> {
  const needle = q.trim().toLowerCase();
  if (needle.length < 2) return [];
  const seen = new Set<number>();
  const out: TaxonHit[] = [];
  for (const pack of await listPacks()) {
    for (const g of Object.values(pack.groups)) {
      for (const s of g?.species ?? []) {
        if (seen.has(s.inat_id)) continue;
        if (iconicGroup && s.grp !== iconicGroup) continue;
        if (s.sci.toLowerCase().includes(needle) || s.common?.toLowerCase().includes(needle)) {
          seen.add(s.inat_id);
          out.push(s);
        }
      }
    }
  }
  const starts = (s: TaxonHit) => Number(!(s.common?.toLowerCase().startsWith(needle) || s.sci.toLowerCase().startsWith(needle)));
  return out.sort((a, b) => starts(a) - starts(b)).slice(0, 12);
}
