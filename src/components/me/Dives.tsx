"use client";

/* eslint-disable @next/next/no-img-element */
import { useEffect, useState } from "react";
import Link from "next/link";
import { useLang, useT } from "@/i18n/LangProvider";
import { lp, LOCALE } from "@/i18n/config";
import { sb } from "@/lib/me/supabase";
import { addSightings, locate, localNow, type Reward as R } from "@/lib/me/actions";
import { collect, XP, type SightingRow } from "@/lib/me/naturalist";
import { speciesHref, type TaxonHit } from "@/lib/me/taxa";
import MeShell, { MeHeading } from "./MeShell";
import TaxonPicker from "./TaxonPicker";
import Reward from "./Reward";

interface DiveRow {
  id: string;
  site: string;
  dived_at: string;
  max_depth_m: number | null;
  duration_min: number | null;
  water_temp_c: number | null;
  visibility_m: number | null;
  entry: string | null;
  kind: string | null;
  gas: string | null;
  buddy: string | null;
  rating: number | null;
  notes: string | null;
}

export default function Dives() {
  return <MeShell>{({ tally }) => <Body rows={tally?.rows ?? []} />}</MeShell>;
}

function Body({ rows }: { rows: SightingRow[] }) {
  const t = useT().me;
  const [adding, setAdding] = useState(false);
  const [dives, setDives] = useState<DiveRow[] | null>(null);
  const load = () =>
    sb()
      .from("dives")
      .select("*")
      .order("dived_at", { ascending: true })
      .then(({ data }) => setDives((data ?? []) as DiveRow[]));
  useEffect(() => {
    if (location.hash === "#new") setAdding(true);
    load();
  }, []);
  const under = rows.filter((r) => r.dive_id);
  return (
    <div>
      <MeHeading title={t.dives.title} lede={t.dives.lede}>
        {!adding && (
          <button className="btn btn-solid" onClick={() => setAdding(true)}>
            + {t.dives.log}
          </button>
        )}
      </MeHeading>
      {adding && (
        <div className="border border-ink/70 bg-card/60 p-5 sm:p-6 mb-10">
          <DiveForm onClose={() => setAdding(false)} onSaved={load} />
        </div>
      )}
      {dives && dives.length > 0 && <Totals dives={dives} under={under} />}
      {!dives ? <p className="label text-ink-2">{t.loading}</p> : !dives.length ? !adding && <p className="text-ink-2">{t.dives.empty}</p> : <Log dives={dives} under={under} />}
    </div>
  );
}

function Totals({ dives, under }: { dives: DiveRow[]; under: SightingRow[] }) {
  const lang = useLang();
  const t = useT().me;
  const minutes = dives.reduce((n, d) => n + (d.duration_min ?? 0), 0);
  const deepest = Math.max(0, ...dives.map((d) => Number(d.max_depth_m ?? 0)));
  const items: [string, string][] = [
    [t.dives.totals.dives, dives.length.toLocaleString(lang)],
    [t.dives.totals.time, t.dives.hours(minutes)],
    [t.dives.totals.deepest, `${deepest} m`],
    [t.dives.totals.species, String(collect(under).length)],
  ];
  return (
    <dl className="grid grid-cols-2 sm:grid-cols-4 border-y-[3px] border-double border-ink mb-8">
      {items.map(([k, v]) => (
        <div key={k} className="py-4 px-2 text-center border-l rule first:border-l-0 [&:nth-child(3)]:border-l-0 sm:[&:nth-child(3)]:border-l">
          <dd className="font-display text-3xl leading-none">{v}</dd>
          <dt className="label text-ink-2 mt-2 !text-[0.56rem]">{k}</dt>
        </div>
      ))}
    </dl>
  );
}

function Log({ dives, under }: { dives: DiveRow[]; under: SightingRow[] }) {
  const lang = useLang();
  const t = useT().me;
  const [open, setOpen] = useState<string | null>(null);
  const numbered = dives.map((d, i) => ({ d, no: i + 1 })).reverse();
  return (
    <ul className="border-t rule">
      {numbered.map(({ d, no }) => {
        const life = under.filter((r) => r.dive_id === d.id);
        return (
          <li key={d.id} className="border-b rule">
            <button className="w-full text-left py-3 grid grid-cols-[3.5rem_1fr_auto] gap-3 items-baseline" onClick={() => setOpen(open === d.id ? null : d.id)} aria-expanded={open === d.id}>
              <span className="label text-ink-2">#{no}</span>
              <span className="min-w-0">
                <span className="font-display text-xl block truncate">{d.site}</span>
                <span className="text-sm text-ink-2">
                  {new Date(d.dived_at).toLocaleDateString(LOCALE[lang], { dateStyle: "medium" })}
                  {d.kind && d.kind !== "scuba" ? ` · ${t.dives.kind[d.kind as keyof typeof t.dives.kind]}` : ""}
                </span>
              </span>
              <span className="text-right font-mono text-sm">
                {d.max_depth_m != null && <span>{d.max_depth_m} m</span>}
                {d.duration_min != null && <span className="text-ink-2"> · {d.duration_min}′</span>}
                {d.rating ? <span className="block text-ochre">{"★".repeat(d.rating)}</span> : null}
              </span>
            </button>
            {open === d.id && (
              <div className="pb-5 pl-[4.25rem] grid gap-3">
                <p className="text-sm text-ink-2 flex flex-wrap gap-x-4">
                  {d.water_temp_c != null && <span>{d.water_temp_c} °C</span>}
                  {d.visibility_m != null && <span>{t.dives.vis}: {d.visibility_m} m</span>}
                  {d.entry && <span>{t.dives.entry[d.entry as keyof typeof t.dives.entry]}</span>}
                  {d.gas && <span>{d.gas}</span>}
                  {d.buddy && <span>{t.dives.buddy}: {d.buddy}</span>}
                </p>
                {d.notes && <p className="italic text-ink-2">{d.notes}</p>}
                {life.length > 0 && (
                  <ul className="flex flex-wrap gap-2">
                    {life.map((r) => (
                      <li key={r.id}>
                        <Link href={lp(lang, speciesHref(r))} className="flex items-center gap-2 border rule bg-card pr-3 hover:border-ink">
                          <span className="w-9 h-9 bg-paper-3 overflow-hidden">{r.img && <img src={r.img} alt="" className="w-full h-full object-cover" />}</span>
                          <span className="text-sm">{r.common ?? r.sci}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function DiveForm({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const t = useT().me;
  const [f, setF] = useState({
    site: "", dived_at: localNow(), kind: "scuba", max_depth_m: "", duration_min: "", water_temp_c: "", visibility_m: "", entry: "boat", gas: "", buddy: "", rating: 0, notes: "",
  });
  const [geo, setGeo] = useState<{ lat: number; lon: number } | null>(null);
  const [life, setLife] = useState<TaxonHit[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<R[] | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const num = (v: string) => (v === "" ? null : Number(v));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const dived_at = new Date(f.dived_at).toISOString();
      const { data, error } = await sb()
        .from("dives")
        .insert({
          site: f.site, lat: geo?.lat ?? null, lon: geo?.lon ?? null, dived_at, kind: f.kind, entry: f.entry, gas: f.gas || null, buddy: f.buddy || null,
          max_depth_m: num(f.max_depth_m), duration_min: num(f.duration_min), water_temp_c: num(f.water_temp_c), visibility_m: num(f.visibility_m),
          rating: f.rating || null, notes: f.notes || null,
        })
        .select("id")
        .single();
      if (error) throw error;
      const r = await addSightings(life.map((h) => ({ taxon: h, seen_at: dived_at, place: f.site, lat: geo?.lat, lon: geo?.lon, source: "dive" as const, dive_id: data.id })));
      setDone([...r, { taxon: life[0] ?? { inat_id: null, sci: f.site, common: null, grp: "other", img: null, observations: null, iucn: null }, isNew: false, xp: XP.dive }]);
      onSaved();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (done)
    return (
      <div>
        <p className="label text-ink-2 mb-2">{t.dives.saved}</p>
        <Reward rewards={done} />
        <button className="btn mt-5" onClick={onClose}>
          ✕
        </button>
      </div>
    );

  return (
    <form onSubmit={save} className="grid gap-5">
      <div className="grid sm:grid-cols-[2fr_1fr_auto] gap-4 items-end">
        <div className="field">
          <span>{t.dives.site}</span>
          <div className="flex gap-2">
            <input required value={f.site} onChange={set("site")} placeholder={t.dives.sitePh} className="flex-1" autoFocus />
            <button
              type="button"
              className="btn !px-3"
              title={t.form.here}
              aria-label={t.form.here}
              onClick={async () => {
                try {
                  const p = await locate();
                  setGeo({ lat: p.lat, lon: p.lon });
                  if (!f.site && p.place) setF({ ...f, site: p.place });
                } catch {}
              }}
            >
              {geo ? "✓" : "⌖"}
            </button>
          </div>
        </div>
        <label className="field">
          <span>{t.dives.date}</span>
          <input type="datetime-local" value={f.dived_at} onChange={set("dived_at")} />
        </label>
        <div className="flex gap-1">
          {(["scuba", "freedive", "snorkel"] as const).map((k) => (
            <button key={k} type="button" className="chip" aria-pressed={f.kind === k} onClick={() => setF({ ...f, kind: k })}>
              {t.dives.kind[k]}
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <label className="field">
          <span>{t.dives.depth}</span>
          <input type="number" min={0} step="0.1" inputMode="decimal" value={f.max_depth_m} onChange={set("max_depth_m")} />
        </label>
        <label className="field">
          <span>{t.dives.duration}</span>
          <input type="number" min={0} inputMode="numeric" value={f.duration_min} onChange={set("duration_min")} />
        </label>
        <label className="field">
          <span>{t.dives.temp}</span>
          <input type="number" step="0.5" inputMode="decimal" value={f.water_temp_c} onChange={set("water_temp_c")} />
        </label>
        <label className="field">
          <span>{t.dives.vis}</span>
          <input type="number" min={0} inputMode="decimal" value={f.visibility_m} onChange={set("visibility_m")} />
        </label>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <label className="field">
          <span>{t.dives.entryLabel}</span>
          <select value={f.entry} onChange={set("entry")}>
            {(["shore", "boat", "liveaboard"] as const).map((k) => (
              <option key={k} value={k}>
                {t.dives.entry[k]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>{t.dives.gas}</span>
          <input value={f.gas} onChange={set("gas")} placeholder={t.dives.gasPh} />
        </label>
        <label className="field">
          <span>{t.dives.buddy}</span>
          <input value={f.buddy} onChange={set("buddy")} />
        </label>
        <div className="field">
          <span>{t.dives.rating}</span>
          <div className="flex gap-1 text-2xl text-ochre py-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" aria-label={`${n}`} onClick={() => setF({ ...f, rating: f.rating === n ? 0 : n })}>
                {n <= f.rating ? "★" : "☆"}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="field">
        <span>{t.dives.life}</span>
        <TaxonPicker onPick={(h) => setLife((l) => (l.some((x) => x.inat_id === h.inat_id) ? l : [...l, h]))} placeholder={t.dives.addLife} clearOnPick />
        {life.length > 0 && (
          <ul className="flex flex-wrap gap-2 mt-3">
            {life.map((h) => (
              <li key={h.inat_id} className="flex items-center gap-2 border border-moss bg-card pr-1">
                <span className="w-9 h-9 bg-paper-3 overflow-hidden">{h.img && <img src={h.img} alt="" className="w-full h-full object-cover" />}</span>
                <span className="text-sm">{h.common ?? h.sci}</span>
                <button type="button" className="px-1.5 text-ink-2 hover:text-stamp" aria-label="✕" onClick={() => setLife((l) => l.filter((x) => x.inat_id !== h.inat_id))}>
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <label className="field">
        <span>{t.dives.notes}</span>
        <textarea rows={3} value={f.notes} onChange={set("notes")} />
      </label>
      {err && <p className="text-sm text-stamp">{err}</p>}
      <div className="flex gap-3">
        <button type="submit" disabled={busy || !f.site} className="btn btn-solid">
          {busy ? t.form.saving : t.dives.save}
        </button>
        <button type="button" onClick={onClose} className="btn">
          {t.form.cancel}
        </button>
      </div>
    </form>
  );
}
