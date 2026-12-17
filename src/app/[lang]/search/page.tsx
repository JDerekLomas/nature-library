import type { Metadata } from "next";
import { searchCodexRanked, codexIn, CODEX_IDS } from "@/lib/codex";
import { asLang } from "@/i18n/config";
import { dict } from "@/i18n/dict";
import { gbifSearch } from "@/lib/gbif";
import { colSearch } from "@/lib/col";
import SpecimenCard from "@/components/SpecimenCard";
import { toCard } from "@/lib/cards";
import SearchBox from "@/components/SearchBox";
import SearchLive from "@/components/SearchLive";

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  return { title: dict(asLang((await params).lang)).rooms.search.title };
}

/** A catalogue that has not answered in time gives up its place: the page is never held for it. */
const within = <T,>(ms: number, p: Promise<T[]>): Promise<T[]> => Promise.race([p.catch(() => [] as T[]), new Promise<T[]>((res) => setTimeout(() => res([]), ms))]);

const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export default async function SearchPage({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams: Promise<{ q?: string }> }) {
  const lang = asLang((await params).lang);
  const T = dict(lang);
  const tt = T.rooms.search;
  const q = ((await searchParams).q ?? "").trim().slice(0, 120);
  const ranked = q ? searchCodexRanked(q, codexIn(lang)) : { hits: [], named: 0 };
  const local = ranked.hits.slice(0, ranked.named);
  // entries that only mention the word among their uses ("oak" in a tanning recipe): shown apart, after the names
  const mentions = ranked.hits.slice(ranked.named);
  // iNaturalist is asked by the reader's browser (SearchLive); only the two catalogues are asked from here
  const [gb, col] = q ? await Promise.all([within(7000, gbifSearch(q, 40)), within(7000, colSearch(q, 30))]) : [[], []];
  const fq = fold(q);
  const have = new Set(ranked.hits.map((e) => e.scientific.toLowerCase()));
  const words = fq.split(/\s+/).filter((w) => w.length > 1);
  // a name that is the query itself, or begins with it, goes before names that merely contain it
  const closeness = (name: string, common?: string) => {
    const n = fold(name);
    const c = common ? fold(common) : "";
    return n === fq || c === fq ? 0 : n.startsWith(fq) || c.startsWith(fq) ? 1 : 2;
  };
  const gbif = gb
    .filter((g) => g.canonicalName && !have.has(g.canonicalName.toLowerCase()) && ["SPECIES", "GENUS", "FAMILY", "SUBSPECIES", "ORDER", "CLASS", "PHYLUM"].includes(g.rank))
    .map((g, i) => ({ g, i, c: closeness(g.canonicalName!, g.vernacularName) }))
    // closest names first; of two equally close, the species before its subspecies
    .sort((a, b) => a.c - b.c || Number(a.g.rank === "SUBSPECIES") - Number(b.g.rank === "SUBSPECIES") || a.i - b.i)
    .map(({ g }) => ({ key: g.key, name: g.canonicalName!, authorship: g.authorship, rank: g.rank, path: [g.kingdom, g.class, g.family].filter(Boolean).join(" › ") }));
  // more from the current Catalogue of Life: its pages hand over to GBIF/iNaturalist when they know the species too
  const inGbif = new Set(gb.map((g) => g.canonicalName?.toLowerCase()));
  const recent = col
    // the Catalogue of Life also answers with look-alikes ("monarch butterfly" → Monarchidae): keep names that hold every word asked for
    .filter((c) => !c.acceptedId && !have.has(c.name.toLowerCase()) && !inGbif.has(c.name.toLowerCase()) && words.every((w) => fold(c.name).includes(w)))
    .map((c, i) => ({ c, i, k: closeness(c.name) }))
    .sort((a, b) => a.k - b.k || a.i - b.i)
    .map(({ c }) => ({ id: c.id, name: c.name, authorship: c.authorship, rank: c.rank, path: c.path }));

  return (
    <div className="mx-auto max-w-[1320px] px-4 sm:px-6 pt-10">
      <p className="label text-ink-2">{tt.kicker}</p>
      <div className="max-w-[720px] mt-3">
        <SearchBox big initial={q} />
      </div>
      {q && (
        <>
          <h1 className="font-display text-4xl mt-10">
            “{q}”
          </h1>
          {local.length > 0 && (
            <section className="mt-8">
              <p className="label text-ink-2 border-b border-ink pb-2">{tt.inCodex(local.length)}</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-6 gap-y-10 mt-6">
                {local.map((e) => (
                  <SpecimenCard key={e.slug} e={toCard(e)} />
                ))}
              </div>
            </section>
          )}
          <SearchLive q={q} codex={CODEX_IDS} gbif={gbif} col={recent} hasCodex={ranked.hits.length > 0} />
          {mentions.length > 0 && (
            <section className="mt-12">
              <p className="label text-ink-2 border-b border-ink pb-2">{tt.mentioned(mentions.length)}</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-6 gap-y-10 mt-6">
                {mentions.map((e) => (
                  <SpecimenCard key={e.slug} e={toCard(e)} />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
