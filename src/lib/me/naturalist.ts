// The naturalist's progress: what a find is worth, ranks, and the seals earned by using the library.
import type { Lang } from "@/i18n/config";

export type Group =
  | "bird" | "mammal" | "fish" | "reptile" | "amphibian" | "insect" | "mollusc" | "arachnid" | "animal" | "plant" | "fungus" | "other";

export const GROUPS: Group[] = ["bird", "mammal", "fish", "reptile", "amphibian", "insect", "mollusc", "arachnid", "animal", "plant", "fungus", "other"];

const ICONIC: Record<string, Group> = {
  Aves: "bird", Mammalia: "mammal", Actinopterygii: "fish", Reptilia: "reptile", Amphibia: "amphibian", Insecta: "insect",
  Mollusca: "mollusc", Arachnida: "arachnid", Animalia: "animal", Plantae: "plant", Fungi: "fungus",
};
// sharks and rays sit under Animalia in iNaturalist's iconic taxa; divers count them as fish
const ELASMOBRANCHII = 47273;

export function groupOf(iconic?: string | null, ancestors?: number[]): Group {
  if (ancestors?.includes(ELASMOBRANCHII)) return "fish";
  return (iconic && ICONIC[iconic]) || "other";
}

/** Group from a codex sheet's kingdom and form. */
export function groupOfEntry(kingdom: string, form?: string): Group {
  if (kingdom === "Plantae") return "plant";
  if (kingdom === "Fungi") return "fungus";
  const f = (form ?? "").toLowerCase();
  const map: Record<string, Group> = { bird: "bird", mammal: "mammal", fish: "fish", reptile: "reptile", amphibian: "amphibian", insect: "insect", mollusc: "mollusc", arachnid: "arachnid" };
  return map[f] ?? (kingdom === "Animalia" ? "animal" : "other");
}

// ---------- rarity: how often anyone on iNaturalist has recorded it ----------
export type Rarity = "common" | "uncommon" | "scarce" | "rare" | "legendary";
export const RARITIES: Rarity[] = ["common", "uncommon", "scarce", "rare", "legendary"];

export function rarityOf(observations?: number | null): Rarity {
  if (observations == null) return "uncommon";
  if (observations >= 50000) return "common";
  if (observations >= 5000) return "uncommon";
  if (observations >= 500) return "scarce";
  if (observations >= 50) return "rare";
  return "legendary";
}

export const RARITY_XP: Record<Rarity, number> = { common: 10, uncommon: 25, scarce: 50, rare: 100, legendary: 200 };
export const RARITY_TONE: Record<Rarity, string> = {
  common: "var(--ink-2)", uncommon: "var(--leaf)", scarce: "var(--moss)", rare: "var(--ochre)", legendary: "var(--stamp)",
};
const IUCN_XP: Record<string, number> = { NT: 25, VU: 50, EN: 100, CR: 200, EW: 200 };
export const THREATENED = new Set(["VU", "EN", "CR", "EW"]);

/** What a species is worth the first time it enters the collection. */
export const findXp = (s: { observations: number | null; iucn: string | null }) => RARITY_XP[rarityOf(s.observations)] + (IUCN_XP[s.iucn ?? ""] ?? 0);

export const XP = { repeat: 2, outing: 15, dive: 20, plant: 10, harvest: 25, activity: 5 };

// ---------- the reader's rows, reduced ----------
export interface SightingRow {
  id: string;
  inat_id: number | null;
  sci: string;
  common: string | null;
  slug: string | null;
  grp: Group;
  img: string | null;
  observations: number | null;
  iucn: string | null;
  seen_at: string;
  place: string | null;
  lat: number | null;
  lon: number | null;
  count: number | null;
  notes: string | null;
  photo_url: string | null;
  source: string;
  outing_id: string | null;
  dive_id: string | null;
}

/** One card in the collection: a species, first found on a date, seen n times. */
export interface Specimen {
  key: string;
  inat_id: number | null;
  sci: string;
  common: string | null;
  slug: string | null;
  grp: Group;
  img: string | null;
  observations: number | null;
  iucn: string | null;
  first: string;
  last: string;
  times: number;
  photo: string | null;
  rarity: Rarity;
  xp: number;
}

export const taxonKey = (s: { inat_id: number | null; sci: string }) => (s.inat_id ? `i${s.inat_id}` : `s${s.sci.toLowerCase()}`);

export function collect(rows: SightingRow[]): Specimen[] {
  const m = new Map<string, Specimen>();
  for (const r of rows) {
    const k = taxonKey(r);
    const cur = m.get(k);
    if (!cur) {
      const rarity = rarityOf(r.observations);
      m.set(k, {
        key: k, inat_id: r.inat_id, sci: r.sci, common: r.common, slug: r.slug, grp: r.grp, img: r.img, observations: r.observations,
        iucn: r.iucn, first: r.seen_at, last: r.seen_at, times: 1, photo: r.photo_url, rarity,
        xp: findXp(r),
      });
    } else {
      cur.times++;
      if (r.seen_at < cur.first) cur.first = r.seen_at;
      if (r.seen_at > cur.last) cur.last = r.seen_at;
      cur.photo ??= r.photo_url;
    }
  }
  return [...m.values()].sort((a, b) => (a.first < b.first ? 1 : -1));
}

export interface Tally {
  specimens: Specimen[];
  sightings: number;
  outings: number;
  dives: number;
  plants: number;
  harvests: number;
  activity: { kind: string; ref: string }[];
}

export function xpOf(t: Tally) {
  const finds = t.specimens.reduce((n, s) => n + s.xp, 0);
  const repeats = (t.sightings - t.specimens.length) * XP.repeat;
  return finds + repeats + t.outings * XP.outing + t.dives * XP.dive + t.plants * XP.plant + t.harvests * XP.harvest + t.activity.length * XP.activity;
}

// ---------- ranks ----------
const RANKS: { xp: number; en: string; es: string }[] = [
  { xp: 0, en: "Wanderer", es: "Caminante" },
  { xp: 100, en: "Forager", es: "Recolector" },
  { xp: 300, en: "Field Hand", es: "Aprendiz de campo" },
  { xp: 700, en: "Observer", es: "Observador" },
  { xp: 1500, en: "Collector", es: "Coleccionista" },
  { xp: 3000, en: "Naturalist", es: "Naturalista" },
  { xp: 6000, en: "Field Naturalist", es: "Naturalista de campo" },
  { xp: 12000, en: "Master Naturalist", es: "Maestro naturalista" },
  { xp: 25000, en: "Linnaean", es: "Linneano" },
];

export function rankOf(xp: number, lang: Lang) {
  let i = 0;
  while (i + 1 < RANKS.length && xp >= RANKS[i + 1].xp) i++;
  const cur = RANKS[i];
  const next = RANKS[i + 1];
  return {
    level: i + 1,
    name: cur[lang],
    next: next ? next[lang] : null,
    floor: cur.xp,
    ceil: next?.xp ?? cur.xp,
    progress: next ? (xp - cur.xp) / (next.xp - cur.xp) : 1,
  };
}

// ---------- seals ----------
type Text = Record<Lang, string>;
export interface Seal {
  id: string;
  name: Text;
  how: Text;
  earned: (t: Tally) => boolean;
}

const count = (t: Tally, g: Group) => t.specimens.filter((s) => s.grp === g).length;
const did = (t: Tally, kind: string) => t.activity.filter((a) => a.kind === kind).length;

export const SEALS: Seal[] = [
  { id: "first-light", name: { en: "First Light", es: "Primera luz" }, how: { en: "Record your first sighting", es: "Registra tu primer avistamiento" }, earned: (t) => t.sightings > 0 },
  { id: "birder", name: { en: "Birder", es: "Pajarero" }, how: { en: "Log a birding outing", es: "Registra una salida de aves" }, earned: (t) => t.outings > 0 },
  { id: "lister", name: { en: "Lister", es: "Listero" }, how: { en: "50 bird species on your life list", es: "50 especies de aves en tu lista de vida" }, earned: (t) => count(t, "bird") >= 50 },
  { id: "centurion", name: { en: "Centurion", es: "Centurión" }, how: { en: "100 bird species", es: "100 especies de aves" }, earned: (t) => count(t, "bird") >= 100 },
  { id: "diver", name: { en: "Diver", es: "Buceador" }, how: { en: "Log your first dive", es: "Registra tu primera inmersión" }, earned: (t) => t.dives > 0 },
  { id: "reef-reader", name: { en: "Reef Reader", es: "Lector de arrecifes" }, how: { en: "25 species of fish", es: "25 especies de peces" }, earned: (t) => count(t, "fish") >= 25 },
  { id: "gardener", name: { en: "Gardener", es: "Jardinero" }, how: { en: "Five plants in your garden", es: "Cinco plantas en tu jardín" }, earned: (t) => t.plants >= 5 },
  { id: "harvester", name: { en: "Harvester", es: "Cosechador" }, how: { en: "Bring in your first harvest", es: "Recoge tu primera cosecha" }, earned: (t) => t.harvests > 0 },
  { id: "botanist", name: { en: "Botanist", es: "Botánico" }, how: { en: "25 plant species seen", es: "25 especies de plantas vistas" }, earned: (t) => count(t, "plant") >= 25 },
  { id: "mycologist", name: { en: "Mycologist", es: "Micólogo" }, how: { en: "10 fungi found", es: "10 hongos encontrados" }, earned: (t) => count(t, "fungus") >= 10 },
  { id: "entomologist", name: { en: "Entomologist", es: "Entomólogo" }, how: { en: "25 insects", es: "25 insectos" }, earned: (t) => count(t, "insect") >= 25 },
  { id: "tree-of-life", name: { en: "Tree of Life", es: "Árbol de la vida" }, how: { en: "Finds in six different groups", es: "Hallazgos en seis grupos distintos" }, earned: (t) => new Set(t.specimens.map((s) => s.grp)).size >= 6 },
  { id: "guardian", name: { en: "Guardian", es: "Guardián" }, how: { en: "See a threatened species (VU, EN or CR)", es: "Ve una especie amenazada (VU, EN o CR)" }, earned: (t) => t.specimens.some((s) => THREATENED.has(s.iucn ?? "")) },
  { id: "legend", name: { en: "Legend", es: "Leyenda" }, how: { en: "Find a species with fewer than 50 records on iNaturalist", es: "Encuentra una especie con menos de 50 registros en iNaturalist" }, earned: (t) => t.specimens.some((s) => s.rarity === "legendary") },
  { id: "identifier", name: { en: "Identifier", es: "Identificador" }, how: { en: "Name something at the Identification Desk", es: "Identifica algo en el Mostrador de Identificación" }, earned: (t) => did(t, "identify") > 0 },
  { id: "herbalist", name: { en: "Herbalist", es: "Herbolario" }, how: { en: "Study ten remedies in the Apothecary", es: "Estudia diez remedios en la Botica" }, earned: (t) => did(t, "apothecary") >= 10 },
  { id: "gerardian", name: { en: "Reader of Gerard", es: "Lector de Gerard" }, how: { en: "Read five chapters of the Herball", es: "Lee cinco capítulos del Herball" }, earned: (t) => did(t, "herball") >= 5 },
  { id: "centum", name: { en: "Hundred Lives", es: "Cien vidas" }, how: { en: "100 species in your collection", es: "100 especies en tu colección" }, earned: (t) => t.specimens.length >= 100 },
];
