"use client";

// The live half of the search page. iNaturalist is asked from the reader's own browser, never from the
// library's server: the server shares one address among all readers and iNaturalist turns it away when busy,
// which used to leave the search waiting for a minute and then empty. GBIF and the Catalogue of Life arrive
// already answered from the server, and are only trimmed here of names iNaturalist has listed above them.
import { useEffect, useState } from "react";
import Link from "next/link";
import { useLang, useT } from "@/i18n/LangProvider";
import { lp, LOCALE } from "@/i18n/config";

interface Taxon {
  id: number;
  name: string;
  rank: string;
  preferred_common_name?: string;
  observations_count: number;
  default_photo?: { square_url: string };
}
export interface GbifHit {
  key: number;
  name: string;
  authorship?: string;
  rank: string;
  path: string;
}
export interface ColHitLite {
  id: string;
  name: string;
  authorship?: string;
  rank: string;
  path: string;
}

export default function SearchLive({ q, codex, gbif, col, hasCodex }: { q: string; codex: Record<number, string>; gbif: GbifHit[]; col: ColHitLite[]; hasCodex: boolean }) {
  const lang = useLang();
  const T = useT();
  const tt = T.rooms.search;
  const R = T.common.ranks;
  const L = (p: string) => lp(lang, p);
  const [live, setLive] = useState<Taxon[] | null>(null);
  const [down, setDown] = useState(false);
  const [again, setAgain] = useState(0);

  useEffect(() => {
    const ctl = new AbortController();
    setLive(null);
    setDown(false);
    const ask = () =>
      fetch(`https://api.inaturalist.org/v1/taxa?q=${encodeURIComponent(q)}&per_page=40&is_active=true&locale=${lang}`, { signal: AbortSignal.any([ctl.signal, AbortSignal.timeout(12000)]) }).then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      });
    // one slow or refused answer is common: ask a second time before saying so
    ask()
      .catch(() => (ctl.signal.aborted ? Promise.reject(new Error("left")) : new Promise((go) => setTimeout(go, 1500)).then(ask)))
      .then((j) => setLive(j.results ?? []))
      .catch((e) => {
        if (ctl.signal.aborted) return;
        console.warn("iNaturalist search", e);
        setDown(true);
        setLive([]);
      });
    return () => ctl.abort();
  }, [q, lang, again]);

  const open = (live ?? []).filter((t) => !codex[t.id]);
  const inat = new Set((live ?? []).map((t) => t.name.toLowerCase()));
  const catalogued = gbif.filter((g) => !inat.has(g.name.toLowerCase()));
  const known = new Set([...inat, ...gbif.map((g) => g.name.toLowerCase())]);
  const recent = col.filter((c) => !known.has(c.name.toLowerCase()));
  const nothing = live !== null && !down && !hasCodex && !open.length && !catalogued.length && !recent.length;

  return (
    <>
      {nothing && <p className="mt-8 text-lg text-ink-2 max-w-[60ch]">{tt.nothing}</p>}
      {(live === null || open.length > 0 || down) && (
        <section className="mt-12">
          <p className="label text-ink-2 border-b border-ink pb-2">{live === null ? tt.inInatReading : down ? tt.inInat(0).replace(/ · 0$/, "") : tt.inInat(open.length)}</p>
          {down && (
            <p className="mt-3 text-sm text-ink-2">
              {tt.inatDown}{" "}
              <button onClick={() => setAgain((n) => n + 1)} className="link-ink">
                {tt.retry}
              </button>
            </p>
          )}
          <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 mt-2">
            {open.map((t) => (
              <li key={t.id} className="border-b rule">
                <Link href={L(`/taxon/${t.id}`)} className="flex items-center gap-4 py-3 group">
                  <span className="w-14 h-14 bg-paper-3 shrink-0 overflow-hidden">
                    {t.default_photo && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={t.default_photo.square_url} alt="" loading="lazy" className="w-full h-full object-cover" />
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="block group-hover:text-moss truncate">{t.preferred_common_name || t.name}</span>
                    <span className="block text-sm text-ink-2 truncate">
                      <i>{t.name}</i> · {(R[t.rank] ?? t.rank).toLowerCase()} · {T.common.observations(t.observations_count.toLocaleString(LOCALE[lang]))}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {catalogued.length > 0 && (
        <section className="mt-12">
          <p className="label text-ink-2 border-b border-ink pb-2">{tt.inGbif(catalogued.length)}</p>
          <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 mt-2">
            {catalogued.map((g) => (
              <li key={g.key} className="border-b rule">
                <Link href={L(`/gbif/${g.key}?stay=1`)} className="block py-3 group">
                  <span className="block group-hover:text-moss">
                    <i>{g.name}</i> <span className="text-ink-2 text-sm">{g.authorship}</span>
                  </span>
                  <span className="block text-sm text-ink-2">
                    {(R[g.rank.toLowerCase()] ?? g.rank).toLowerCase()} · {g.path}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {recent.length > 0 && (
        <section className="mt-12">
          <p className="label text-ink-2 border-b border-ink pb-2">{tt.inCol(recent.length)}</p>
          <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 mt-2">
            {recent.map((c) => (
              <li key={c.id} className="border-b rule">
                <Link href={L(`/col/${encodeURIComponent(c.id)}${["species", "subspecies", "variety", "form"].includes(c.rank) ? "" : "?stay=1"}`)} className="block py-3 group">
                  <span className="block group-hover:text-moss">
                    <i>{c.name}</i> <span className="text-ink-2 text-sm">{c.authorship}</span>
                  </span>
                  <span className="block text-sm text-ink-2">
                    {(R[c.rank] ?? c.rank).toLowerCase()} · {c.path}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
