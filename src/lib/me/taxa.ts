// Species lookup for the journal: iNaturalist's taxa, so any living thing can be logged.
import { groupOf, type Group } from "./naturalist";
import { INAT_LOCALE, type Lang } from "@/i18n/config";
import { inatFetch } from "@/lib/inat-gate";

export interface TaxonHit {
  inat_id: number;
  sci: string;
  common: string | null;
  rank: string;
  grp: Group;
  img: string | null;
  observations: number | null;
  iucn: string | null;
}

const IUCN: Record<number, string> = { 10: "LC", 20: "NT", 30: "VU", 40: "EN", 50: "CR", 60: "EW", 70: "EX" };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function toHit(r: any): TaxonHit {
  return {
    inat_id: r.id,
    sci: r.name,
    common: r.preferred_common_name ?? null,
    rank: r.rank,
    grp: groupOf(r.iconic_taxon_name, r.ancestor_ids),
    img: r.default_photo?.medium_url ?? r.default_photo?.square_url ?? null,
    observations: r.observations_count ?? null,
    iucn: IUCN[r.conservation_status?.iucn] ?? null,
  };
}

/** Species-level (and below) matches for a typed name, common or scientific. */
export async function searchTaxa(q: string, lang: Lang, opts: { iconic?: string; signal?: AbortSignal } = {}): Promise<TaxonHit[]> {
  const u = new URL("https://api.inaturalist.org/v1/taxa/autocomplete");
  u.searchParams.set("q", q);
  u.searchParams.set("per_page", "10");
  u.searchParams.set("locale", INAT_LOCALE[lang]);
  u.searchParams.set("is_active", "true");
  if (opts.iconic) u.searchParams.set("iconic_taxa", opts.iconic);
  const r = await inatFetch(u, { signal: opts.signal });
  if (!r.ok) return [];
  const j = await r.json();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (j.results ?? []).filter((x: any) => x.rank_level <= 10).map(toHit);
}

export async function taxonById(id: number, lang: Lang): Promise<TaxonHit | null> {
  const r = await inatFetch(`https://api.inaturalist.org/v1/taxa/${id}?locale=${INAT_LOCALE[lang]}`);
  if (!r.ok) return null;
  const j = await r.json();
  return j.results?.[0] ? toHit(j.results[0]) : null;
}

/** Best match for a scientific name (used where a page knows only the binomial). */
export async function taxonByName(sci: string, lang: Lang): Promise<TaxonHit | null> {
  const r = await inatFetch(`https://api.inaturalist.org/v1/taxa?q=${encodeURIComponent(sci)}&rank_level=10&per_page=5&locale=${INAT_LOCALE[lang]}`);
  if (!r.ok) return null;
  const j = await r.json();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const hit = (j.results ?? []).find((x: any) => x.name.toLowerCase() === sci.toLowerCase()) ?? j.results?.[0];
  return hit ? toHit(hit) : null;
}

/** Where a sighting links: the codex sheet when there is one, otherwise the live iNaturalist page in the library. */
export const speciesHref = (s: { slug: string | null; inat_id: number | null; sci: string }) =>
  s.slug ? `/species/${s.slug}` : s.inat_id ? `/taxon/${s.inat_id}` : `/search?q=${encodeURIComponent(s.sci)}`;
