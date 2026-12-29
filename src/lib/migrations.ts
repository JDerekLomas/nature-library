// The Migrations room's two registers.
// register.json: every species an open dataset lists as migratory, with the datasets that say so
//   (built by scripts/migrations/build-register.mjs; sources and rules in data/migrations/README.md).
// tracks-index.json: species with journeys of tagged animals in public/migrations/tracks/<slug>.json
//   (built by the scripts in scripts/tracks; every file names its dataset, authors and licence).
// track-names-es.json: Spanish names (IOC, SeaLifeBase, GBIF) of tracked species the register does not list.
// track-links.json: tracked species the register lists under another name (scripts/migrations/link-tracks.mjs).
//
// Which tracked species the room shows: those the register lists as migratory, and those whose tagged animals
// were at some point at least FAR_KM apart. A tagged coyote or bobcat that never left its home range is not a
// migration, so its file is kept but the room does not show it.
import "server-only";
import registerData from "../../data/migrations/register.json";
import tracksData from "../../data/migrations/tracks-index.json";
import facesData from "../../data/migrations/faces.json";
import linksData from "../../data/migrations/track-links.json";
import namesEs from "../../data/migrations/track-names-es.json";
import type { Lang } from "@/i18n/config";

export type Group = "birds" | "mammals" | "fishes" | "reptiles" | "amphibians" | "insects" | "other";
export const GROUPS: Group[] = ["birds", "mammals", "fishes", "reptiles", "amphibians", "insects", "other"];

export interface Migrant {
  slug: string;
  sci: string;
  en: string | null;
  es: string | null;
  group: Group;
  order?: string | null;
  family?: string | null;
  kinds: string[];
  gbif: number | null;
  src: string[];
}
export interface Source {
  title: string;
  citation?: string;
  licence?: string;
  url?: string;
  species?: number;
}
export interface Tracked {
  slug: string;
  sci: string;
  en: string | null;
  es?: string | null;
  group: Group;
  individuals: number;
  points: number;
  from: string;
  to: string;
  maxKm: number;
  licences: string[];
}
export interface Face {
  img: string;
  attribution: string;
  /** where the picture comes from: iNaturalist, Wikimedia Commons, or a GBIF occurrence record */
  src?: "inaturalist" | "commons" | "gbif";
  inat?: number;
  /** the picture's own page, where the source has one */
  link?: string;
  /** a museum specimen, not a living animal */
  specimen?: boolean;
}

const reg = registerData as unknown as { built: string; sources: Record<string, Source>; species: Migrant[] };
export const SOURCES = reg.sources;
export const MIGRANTS = reg.species;
export const FACES = facesData as unknown as Record<string, Face>;
export const FAR_KM = 500;
/** A species' picture: filed under the page's slug, or under the slug of its track file. */
export const faceOf = (page: string, trackSlug?: string | null): Face | undefined => FACES[page] ?? (trackSlug ? FACES[trackSlug] : undefined);
/** The same picture at list-row size. Each source serves sizes by address. */
export const smallFace = (img: string) =>
  img.replace(/\/large\.(\w+)$/, "/small.$1").replace("/1280px-", "/330px-").replace("/image/cache/1024x/", "/image/cache/330x/");

const LINKS = linksData as Record<string, string | null>;
const bySlug = new Map(MIGRANTS.map((m) => [m.slug, m]));
const byGbif = new Map(MIGRANTS.filter((m) => m.gbif).map((m) => [m.gbif!, m]));

export const slugOf = (sci: string) => sci.trim().toLowerCase().replace(/\s+/g, "-");
/** The slug of a species' page: the register's name for it where the register has one. */
export const pageSlug = (slug: string) => (bySlug.has(slug) ? slug : LINKS[slug] ?? slug);
export const getMigrant = (slug: string) => bySlug.get(slug);

/** Tracked species the room shows (see the rule above). `slug` names the track file, `page` the species' page. */
export const TRACKED = (tracksData as unknown as { species: Tracked[] }).species
  // a study may give two names for one animal ("American Black Bear,black bear"): the first is kept
  .map((t) => ({ ...t, en: t.en?.split(",")[0].trim() ?? null, es: (namesEs as Record<string, string>)[t.slug] ?? null, page: pageSlug(t.slug) }))
  .filter((t) => bySlug.has(t.page) || t.maxKm >= FAR_KM);
const trackedByPage = new Map(TRACKED.map((t) => [t.page, t]));
/** The tracked journeys for a species' page, if the room holds any. */
export const getTracked = (page: string) => trackedByPage.get(page);

/** The migration page for a species, if the room has one: by GBIF key, else by scientific name. */
export function migrationFor(o: { gbif?: number | null; sci?: string | null }): string | null {
  const m = (o.gbif ? byGbif.get(o.gbif) : undefined) ?? (o.sci ? bySlug.get(slugOf(o.sci)) : undefined);
  if (m) return m.slug;
  const page = o.sci ? pageSlug(slugOf(o.sci)) : null;
  return page && (bySlug.has(page) || trackedByPage.has(page)) ? page : null;
}

/** The name to print: the reader's language if the sources give one, with its first letter capitalised as a heading wants. */
export const nameOf = (m: { en: string | null; es?: string | null; sci: string }, lang: Lang) => {
  const n = (lang === "es" ? m.es ?? m.en : m.en) ?? m.sci;
  return n.charAt(0).toLocaleUpperCase(lang) + n.slice(1);
};

/** Every slug the room has a page for: the register, plus tracked species the register does not list. */
export const allSlugs = () => [...new Set([...MIGRANTS.map((m) => m.slug), ...TRACKED.map((t) => t.page)])];
