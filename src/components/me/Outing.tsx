"use client";

/* eslint-disable @next/next/no-img-element */
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useLang, useT } from "@/i18n/LangProvider";
import { lp } from "@/i18n/config";
import { localNow, newEntryId, record, type Reward as R } from "@/lib/me/actions";
import type { TaxonHit } from "@/lib/me/taxa";
import { XP } from "@/lib/me/naturalist";
import PlaceField from "@/components/near/PlaceField";
import LifeNear from "@/components/near/LifeNear";
import MeShell, { MeHeading } from "./MeShell";
import TaxonPicker from "./TaxonPicker";
import Reward from "./Reward";

type Protocol = "stationary" | "traveling" | "incidental";

/** A birding outing, counted as it happens: tap a bird to add one. */
export default function Outing() {
  return <MeShell>{() => <Tally />}</MeShell>;
}

// an outing in progress is kept on the device as it is counted: a reload, a call or a dead battery must not lose the morning
const DRAFT = "nl-outing-draft";
interface Draft {
  id: string;
  started: number;
  startAt: string;
  place: string;
  geo: { lat: number; lon: number } | null;
  protocol: Protocol;
  counts: { hit: TaxonHit; n: number }[];
  km: string;
  minutes: string;
  /** when the tally was last touched: an outing picked up the next morning did not last all night */
  edited: number;
  notes: string;
  complete: boolean;
}
function readDraft(): Draft | null {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT) ?? "null") as Draft | null;
    // older than two days is not this outing any more
    return d && Array.isArray(d.counts) && d.counts.length && Date.now() - d.started < 48 * 3600 * 1000 ? d : null;
  } catch {
    return null;
  }
}

function Tally() {
  const lang = useLang();
  const T = useT();
  const t = T.me;
  const [started, setStarted] = useState(() => Date.now());
  const [startAt, setStartAt] = useState(localNow());
  const [now, setNow] = useState(Date.now());
  const [place, setPlace] = useState("");
  const [geo, setGeo] = useState<{ lat: number; lon: number } | null>(null);
  const [protocol, setProtocol] = useState<Protocol>("traveling");
  const [counts, setCounts] = useState<{ hit: TaxonHit; n: number }[]>([]);
  const [minutes, setMinutes] = useState("");
  const [km, setKm] = useState("");
  const [complete, setComplete] = useState(true);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<R[] | null>(null);
  const [queued, setQueued] = useState(false);
  const [resumed, setResumed] = useState(false);
  const entryId = useRef(newEntryId()); // one id per outing: pressing Save again after a failure cannot log it twice
  const loaded = useRef(false);

  // pick up an outing that was under way on this device
  useEffect(() => {
    const d = readDraft();
    if (d) {
      entryId.current = d.id;
      setStarted(d.started);
      setStartAt(d.startAt);
      setPlace(d.place);
      setGeo(d.geo);
      setProtocol(d.protocol);
      setCounts(d.counts);
      setKm(d.km);
      setMinutes(d.minutes || String(Math.max(1, Math.round(((d.edited ?? Date.now()) - d.started) / 60000))));
      setNotes(d.notes);
      setComplete(d.complete);
      setResumed(true);
    }
    loaded.current = true;
  }, []);
  useEffect(() => {
    if (!loaded.current || done) return;
    try {
      if (counts.length) localStorage.setItem(DRAFT, JSON.stringify({ id: entryId.current, started, startAt, place, geo, protocol, counts, km, minutes, edited: Date.now(), notes, complete } satisfies Draft));
      else localStorage.removeItem(DRAFT);
    } catch {}
  }, [started, startAt, place, geo, protocol, counts, km, minutes, notes, complete, done]);
  const fresh = () => {
    try {
      localStorage.removeItem(DRAFT);
    } catch {}
    entryId.current = newEntryId();
    setStarted(Date.now());
    setStartAt(localNow());
    setCounts([]);
    setKm("");
    setMinutes("");
    setNotes("");
    setResumed(false);
  };

  useEffect(() => {
    const i = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(i);
  }, []);
  const elapsed = Math.max(1, Math.round((now - started) / 60000));

  const bump = (hit: TaxonHit, d = 1) =>
    setCounts((cs) => {
      const i = cs.findIndex((c) => c.hit.inat_id === hit.inat_id);
      if (i < 0) return d > 0 ? [{ hit, n: d }, ...cs] : cs;
      const n = cs[i].n + d;
      return n <= 0 ? cs.filter((_, j) => j !== i) : cs.map((c, j) => (j === i ? { ...c, n } : c));
    });

  const inTally = useMemo(() => new Map(counts.map((c) => [c.hit.inat_id, c.n])), [counts]);

  const save = async () => {
    if (!counts.length) return;
    setBusy(true);
    setErr(null);
    try {
      const when = new Date(startAt);
      const seen_at = (isNaN(+when) ? new Date(started) : when).toISOString();
      const r = await record({
        id: entryId.current,
        kind: "outing",
        title: place || seen_at.slice(0, 10),
        parent: {
          table: "outings",
          row: {
            place: place || null, lat: geo?.lat ?? null, lon: geo?.lon ?? null, started_at: seen_at, protocol,
            // an incidental list is by definition not a complete one
            complete: protocol === "incidental" ? false : complete,
            duration_min: minutes && !isNaN(Number(minutes)) ? Math.round(Number(minutes)) : elapsed, distance_km: protocol === "traveling" && km ? Number(km) : null, notes: notes || null,
          },
        },
        sightings: counts.map(({ hit, n }) => ({ taxon: hit, count: n, seen_at, place, lat: geo?.lat, lon: geo?.lon, source: "outing" as const })),
      });
      try {
        localStorage.removeItem(DRAFT);
      } catch {}
      setQueued(r.queued);
      setDone(r.rewards);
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
        {queued && <p className="text-sm text-moss mt-3">{T.near.offline.queued}</p>}
        <div className="mt-6 flex gap-3">
          <Link href={lp(lang, "/me/birding")} className="btn btn-solid">
            {t.birding.title} →
          </Link>
        </div>
      </div>
    );

  const total = counts.reduce((n, c) => n + c.n, 0);

  return (
    <div>
      <MeHeading title={t.birding.newOuting} lede={t.birding.outingLede} />
      {resumed && (
        <p className="text-sm text-moss -mt-3 mb-5">
          {t.birding.resume}{" "}
          <button type="button" className="underline text-ink-2" onClick={fresh}>
            {t.birding.discardDraft}
          </button>
        </p>
      )}
      <div className="grid lg:grid-cols-[1fr_380px] gap-8 items-start">
        <div className="grid grid-cols-1 gap-6 min-w-0">
          <div className="grid grid-cols-1 gap-4">
            <PlaceField label={t.birding.place} place={place} geo={geo} onPlace={setPlace} onGeo={setGeo} placeholder={t.form.wherePh} />
            <label className="field">
              <span>{t.birding.started}</span>
              <input type="datetime-local" value={startAt} max={localNow()} onChange={(e) => setStartAt(e.target.value)} required />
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

          {geo && <LifeNear room="outing" at={{ ...geo, label: place }} onPick={(h) => bump(h)} picked={inTally} byMonth radius={10} />}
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
            <input type="checkbox" checked={protocol !== "incidental" && complete} disabled={protocol === "incidental"} onChange={(e) => setComplete(e.target.checked)} className="mt-1 accent-[var(--moss)]" />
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
