"use client";

/* eslint-disable @next/next/no-img-element */
import { useEffect, useState } from "react";
import Link from "next/link";
import { useLang, useT } from "@/i18n/LangProvider";
import { INAT_LOCALE, lp } from "@/i18n/config";
import { sb } from "@/lib/me/supabase";
import { addSightings, locate, localNow, type Reward as R } from "@/lib/me/actions";
import { toHit, type TaxonHit } from "@/lib/me/taxa";
import { XP } from "@/lib/me/naturalist";
import MeShell, { MeHeading } from "./MeShell";
import TaxonPicker from "./TaxonPicker";
import Reward from "./Reward";

type Protocol = "stationary" | "traveling" | "incidental";

/** A birding outing, counted as it happens: tap a bird to add one. */
export default function Outing() {
  return <MeShell>{() => <Tally />}</MeShell>;
}

function Tally() {
  const lang = useLang();
  const t = useT().me;
  const [started] = useState(() => new Date());
  const [startAt, setStartAt] = useState(localNow());
  const [now, setNow] = useState(Date.now());
  const [place, setPlace] = useState("");
  const [geo, setGeo] = useState<{ lat: number; lon: number } | null>(null);
  const [protocol, setProtocol] = useState<Protocol>("traveling");
  const [counts, setCounts] = useState<{ hit: TaxonHit; n: number }[]>([]);
  const [nearby, setNearby] = useState<TaxonHit[]>([]);
  const [minutes, setMinutes] = useState("");
  const [km, setKm] = useState("");
  const [complete, setComplete] = useState(true);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<R[] | null>(null);

  useEffect(() => {
    const i = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(i);
  }, []);
  const elapsed = Math.max(1, Math.round((now - started.getTime()) / 60000));

  // the birds most often recorded within 10 km, for one-tap counting
  useEffect(() => {
    if (!geo) return;
    fetch(
      `https://api.inaturalist.org/v1/observations/species_counts?lat=${geo.lat}&lng=${geo.lon}&radius=10&iconic_taxa=Aves&quality_grade=research&per_page=40&locale=${INAT_LOCALE[lang]}`
    )
      .then((r) => r.json())
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .then((j) => setNearby((j.results ?? []).map((x: any) => toHit(x.taxon))))
      .catch(() => {});
  }, [geo, lang]);

  const here = async () => {
    try {
      const p = await locate();
      setGeo({ lat: p.lat, lon: p.lon });
      if (p.place && !place) setPlace(p.place);
    } catch {}
  };

  const bump = (hit: TaxonHit, d = 1) =>
    setCounts((cs) => {
      const i = cs.findIndex((c) => c.hit.inat_id === hit.inat_id);
      if (i < 0) return d > 0 ? [{ hit, n: d }, ...cs] : cs;
      const n = cs[i].n + d;
      return n <= 0 ? cs.filter((_, j) => j !== i) : cs.map((c, j) => (j === i ? { ...c, n } : c));
    });

  const save = async () => {
    if (!counts.length) return;
    setBusy(true);
    setErr(null);
    try {
      const seen_at = new Date(startAt).toISOString();
      const { data, error } = await sb()
        .from("outings")
        .insert({
          place: place || null, lat: geo?.lat ?? null, lon: geo?.lon ?? null, started_at: seen_at, protocol, complete,
          duration_min: minutes ? Number(minutes) : elapsed, distance_km: km ? Number(km) : null, notes: notes || null,
        })
        .select("id")
        .single();
      if (error) throw error;
      const r = await addSightings(
        counts.map(({ hit, n }) => ({ taxon: hit, count: n, seen_at, place, lat: geo?.lat, lon: geo?.lon, source: "outing" as const, outing_id: data.id }))
      );
      setDone(r);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (done)
    return (
      <div className="max-w-[720px]">
        <MeHeading title={t.birding.saved} />
        {/* the outing itself is worth XP on top of the birds */}
        <Reward rewards={[...done, { taxon: done[0].taxon, isNew: false, xp: XP.outing }]} />
        <div className="mt-6 flex gap-3">
          <Link href={lp(lang, "/me/birding")} className="btn btn-solid">
            {t.birding.title} →
          </Link>
        </div>
      </div>
    );

  const inTally = new Map(counts.map((c) => [c.hit.inat_id, c.n]));
  const total = counts.reduce((n, c) => n + c.n, 0);

  return (
    <div>
      <MeHeading title={t.birding.newOuting} lede={t.birding.outingLede} />
      <div className="grid lg:grid-cols-[1fr_380px] gap-8 items-start">
        <div className="grid gap-6">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="field">
              <span>{t.birding.place}</span>
              <div className="flex gap-2">
                <input value={place} onChange={(e) => setPlace(e.target.value)} placeholder={t.form.wherePh} className="flex-1" />
                <button type="button" onClick={here} className="btn !px-3 shrink-0" title={t.form.here} aria-label={t.form.here}>
                  {geo ? "✓" : "⌖"}
                </button>
              </div>
            </div>
            <label className="field">
              <span>{t.birding.started}</span>
              <input type="datetime-local" value={startAt} onChange={(e) => setStartAt(e.target.value)} />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            {(["traveling", "stationary", "incidental"] as Protocol[]).map((p) => (
              <button key={p} type="button" className="chip" aria-pressed={protocol === p} onClick={() => setProtocol(p)}>
                {t.birding.protocol[p]}
              </button>
            ))}
          </div>

          <div className="field">
            <span>{t.birding.addBird}</span>
            <TaxonPicker onPick={(h) => bump(h)} placeholder={t.form.speciesPh} iconic="Aves" clearOnPick />
          </div>

          {nearby.length > 0 && (
            <ul className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2">
              {nearby.map((h) => {
                const n = inTally.get(h.inat_id);
                return (
                  <li key={h.inat_id}>
                    <button
                      type="button"
                      onClick={() => bump(h)}
                      className={`w-full flex items-center gap-2 p-1.5 border text-left transition-colors ${n ? "border-moss bg-moss/10" : "rule bg-card hover:border-ink"}`}
                    >
                      <span className="w-10 h-10 shrink-0 bg-paper-3 overflow-hidden">{h.img && <img src={h.img} alt="" className="w-full h-full object-cover" />}</span>
                      <span className="text-sm leading-tight flex-1 min-w-0 line-clamp-2">{h.common ?? h.sci}</span>
                      {n && <span className="font-display text-xl text-moss pr-1">{n}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <aside className="border border-ink/70 bg-card p-4 lg:sticky lg:top-24">
          <div className="flex items-baseline justify-between border-b rule pb-2">
            <h2 className="font-display text-2xl">{t.birding.tally}</h2>
            <span className="label text-ink-2">
              {t.birding.species(counts.length)} · {total} · {elapsed} min
            </span>
          </div>
          {!counts.length && <p className="text-sm text-ink-2 py-6 text-center">{t.birding.noTally}</p>}
          <ul className="max-h-[46vh] overflow-auto">
            {counts.map(({ hit, n }) => (
              <li key={hit.inat_id} className="flex items-center gap-2 py-2 border-b rule">
                <span className="flex-1 min-w-0 leading-tight text-[0.95rem] truncate">{hit.common ?? hit.sci}</span>
                <button type="button" onClick={() => bump(hit, -1)} className="w-8 h-8 border rule hover:border-ink" aria-label="−1">
                  −
                </button>
                <span className="font-display text-xl w-8 text-center">{n}</span>
                <button type="button" onClick={() => bump(hit, 1)} className="w-8 h-8 border border-ink hover:bg-moss hover:text-paper" aria-label="+1">
                  +
                </button>
              </li>
            ))}
          </ul>
          <div className="grid grid-cols-2 gap-3 mt-4">
            <label className="field">
              <span>{t.birding.duration}</span>
              <input type="number" min={0} value={minutes} placeholder={String(elapsed)} onChange={(e) => setMinutes(e.target.value)} />
            </label>
            <label className="field">
              <span>{t.birding.distance}</span>
              <input type="number" min={0} step="0.1" value={km} onChange={(e) => setKm(e.target.value)} disabled={protocol !== "traveling"} />
            </label>
          </div>
          <label className="field mt-3">
            <span>{t.form.notes}</span>
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
          <label className="flex gap-2 items-start mt-3 text-sm">
            <input type="checkbox" checked={complete} onChange={(e) => setComplete(e.target.checked)} className="mt-1 accent-[var(--moss)]" />
            {t.birding.complete}
          </label>
          {err && <p className="text-sm text-stamp mt-2">{err}</p>}
          <button type="button" onClick={save} disabled={busy || !counts.length} className="btn btn-solid w-full mt-4">
            {busy ? t.form.saving : t.birding.finish}
          </button>
        </aside>
      </div>
    </div>
  );
}
