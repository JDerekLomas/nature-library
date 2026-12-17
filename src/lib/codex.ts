import "server-only";
import built from "../../data/codex.built.json";
import gerardData from "../../data/gerard.json";
import esData from "../../data/codex.es.json";
import type { Lang } from "@/i18n/config";
import type { Entry, GerardChapter } from "./types";

export const CODEX = built as unknown as Entry[];
export const GERARD = gerardData as unknown as GerardChapter[];
export { GERARD_BOOK, gerardPage, gerardUrl } from "./gerard-urls";

const bySlug = new Map(CODEX.map((e) => [e.slug, e]));
const byInat = new Map(CODEX.filter((e) => e.inatId).map((e) => [e.inatId!, e]));
/** iNaturalist taxon id → codex slug, for client panels that list live species and want the library's own sheet when it has one. */
export const CODEX_IDS: Record<number, string> = Object.fromEntries(CODEX.filter((e) => e.inatId).map((e) => [e.inatId!, e.slug]));

export const getEntry = (slug: string) => bySlug.get(slug);
export const getByInat = (id: number) => byInat.get(id);
const bySci = new Map(CODEX.map((e) => [e.scientific.toLowerCase(), e]));
/** The codex sheet for a scientific name, if the library has written one. */
export const getBySci = (name: string) => bySci.get(name.trim().toLowerCase());
export const onShelf = (shelf: string) => CODEX.filter((e) => e.shelves?.includes(shelf));

export function relatives(e: Entry, n = 6) {
  const fam = CODEX.filter((x) => x.slug !== e.slug && x.family && x.family === e.family);
  const shelf = CODEX.filter(
    (x) => x.slug !== e.slug && !fam.includes(x) && x.kingdom === e.kingdom && x.shelves.some((s) => e.shelves.includes(s))
  );
  return [...fam, ...shelf].slice(0, n);
}

/** Fold case, accents and the grey/gray spelling, so "ajolote" finds "Ajolote" and "gray wolf" finds "Grey wolf". */
const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\bgrey/g, "gray");

const ESCAPE = /[.*+?^${}()|[\]\\]/g;

/**
 * How well a text answers one query word: the whole text, its opening, a whole word inside it, the start of a word.
 * A match inside a word does not count: "oak" is not in "soak" or "cloak". A plural asks for its singular too ("oaks" finds "oak").
 */
function wordScore(text: string, w: string): number {
  if (text === w) return 1;
  const forms = [w, ...(w.length > 3 && w.endsWith("es") ? [w.slice(0, -2)] : []), ...(w.length > 3 && w.endsWith("s") ? [w.slice(0, -1)] : [])];
  let best = 0;
  for (const f of forms) {
    const i = text.search(new RegExp("(^|[^a-z0-9])" + f.replace(ESCAPE, "\\$&")));
    if (i < 0) continue;
    const at = i === 0 && text.startsWith(f) ? 0 : i + 1;
    const whole = !/[a-z0-9]/.test(text[at + f.length] ?? "");
    const sc = (at === 0 ? (whole ? 0.9 : 0.7) : whole ? 0.8 : 0.5) * (f === w ? 1 : 0.95);
    if (sc > best) best = sc;
  }
  return best;
}

/** A name answers a query when every word of the query is in it; the phrase in the query's own order scores highest. */
function nameScore(text: string | undefined, words: string[], phrase: string): number {
  if (!text) return 0;
  const t = fold(text);
  if (t === phrase) return 1;
  let sum = 0;
  for (const w of words) {
    const sc = wordScore(t, w);
    if (!sc) return 0;
    sum += sc;
  }
  const avg = sum / words.length;
  // "wolf" as the last word of "Grey wolf" is the animal itself; in "African wild dog (painted wolf)" it is an aside
  const last = t.replace(/\s*\(.*\)\s*$/, "").split(/[^a-z0-9]+/).pop();
  const head = words.length === 1 && (last === words[0] || last === words[0].replace(/e?s$/, "")) ? 0.05 : 0;
  return Math.min(0.99, (words.length > 1 && t.includes(phrase) ? avg : avg * (words.length > 1 ? 0.92 : 1)) + head);
}

/**
 * The codex entries a query names, best first. Names decide the order (common, scientific, other names, family);
 * a word found only among an entry's uses or abilities ranks last, and only when it stands as a whole word.
 * `named` is how many of the results the query names outright; the rest only mention it.
 */
export function searchCodexRanked(q: string, list: Entry[] = CODEX): { hits: Entry[]; named: number } {
  const phrase = fold(q.trim()).replace(/\s+/g, " ");
  const words = phrase.split(" ").filter(Boolean);
  if (!words.length) return { hits: [], named: 0 };
  const scored: { e: Entry; s: number }[] = [];
  for (const e of list) {
    let s = Math.max(
      nameScore(e.common, words, phrase) * 100,
      nameScore(e.scientific, words, phrase) * 95,
      ...(e.otherNames ?? []).map((n) => nameScore(n, words, phrase) * 85),
      nameScore(e.family, words, phrase) * 60
    );
    if (!s) {
      const said = [...(e.abilities ?? []), ...(e.medicinal?.uses.flatMap((u) => [u.use, u.tradition]) ?? [])];
      if (said.some((x) => words.every((w) => wordScore(fold(x), w) >= 0.75))) s = 10;
    }
    if (s) scored.push({ e, s });
  }
  scored.sort((a, b) => b.s - a.s || (b.e.observations ?? 0) - (a.e.observations ?? 0) || a.e.common.localeCompare(b.e.common));
  return { hits: scored.map((x) => x.e), named: scored.filter((x) => x.s > 10).length };
}

export const searchCodex = (q: string, list: Entry[] = CODEX) => searchCodexRanked(q, list).hits;

export const coverPhoto = (e: Entry) => e.photos?.[0]?.url ?? e.plates?.[0]?.img;

export const KINGDOM_LABEL: Record<string, string> = {
  Plantae: "Plants",
  Animalia: "Animals",
  Fungi: "Fungi",
  Protista: "Protists",
  Protozoa: "Protozoa",
  Chromista: "Chromists",
};

// ——— localisation ———
const ES = esData as unknown as Record<string, Partial<Entry>>;

/** Deep-merge a translated overlay onto an entry: objects merge, arrays of objects merge by index, other values replace. */
function overlay<T>(base: T, top: unknown): T {
  if (top === undefined || top === null) return base;
  if (Array.isArray(base) && Array.isArray(top)) {
    if (base.length && typeof base[0] === "object") return base.map((b, i) => overlay(b, top[i])) as T;
    return top as T;
  }
  if (base && typeof base === "object" && typeof top === "object") {
    const out = { ...(base as Record<string, unknown>) };
    for (const [k, v] of Object.entries(top as Record<string, unknown>)) out[k] = overlay(out[k], v);
    return out as T;
  }
  return top as T;
}

export function localize(e: Entry, lang: Lang): Entry {
  if (lang === "en") return e;
  const o = ES[e.slug];
  return o ? { ...overlay(e, o), translated: true } as Entry : e;
}
// translated once per language per server instance, not on every request
const BY_LANG = new Map<Lang, Entry[]>();
export const codexIn = (lang: Lang) => {
  if (lang === "en") return CODEX;
  let list = BY_LANG.get(lang);
  if (!list) BY_LANG.set(lang, (list = CODEX.map((e) => localize(e, lang))));
  return list;
};
export const hasTranslation = (slug: string) => !!ES[slug];
