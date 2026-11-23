"use client";

/* eslint-disable @next/next/no-img-element */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useLang, useT } from "@/i18n/LangProvider";
import { lp, LOCALE } from "@/i18n/config";
import { sb, sessionUid } from "@/lib/me/supabase";
import { deleteParent, localNow, newEntryId, record, type Reward as R } from "@/lib/me/actions";
import { collect, XP, type SightingRow } from "@/lib/me/naturalist";
import { speciesHref, type TaxonHit } from "@/lib/me/taxa";
import { fmtCoord } from "@/lib/places";
import { isOffline, keep, kept } from "@/lib/offline/db";
import { onOutbox, pending } from "@/lib/offline/outbox";
import PlaceField from "@/components/near/PlaceField";
import LifeNear from "@/components/near/LifeNear";
import MeShell, { MeHeading } from "./MeShell";
import TaxonPicker from "./TaxonPicker";
import Reward from "./Reward";

// ---- units: everything is stored in metres and °C; a diver who thinks in feet types and reads feet ----
const FT = 0.3048;
const UNITS_KEY = "nl-units";
function useUnits() {
  const [imperial, setImperial] = useState(false);
  useEffect(() => {
    try {
      setImperial(localStorage.getItem(UNITS_KEY) === "imperial");
    } catch {}
  }, []);
  const set = (v: boolean) => {
    setImperial(v);
    try {
      localStorage.setItem(UNITS_KEY, v ? "imperial" : "metric");
    } catch {}
  };
  return {
    imperial,
    set,
    /** a stored length, as the diver reads it */
    len: (m: number | null) => (m == null ? null : imperial ? `${Math.round(Number(m) / FT)} ft` : `${Number(m)} m`),
    temp: (c: number | null) => (c == null ? null : imperial ? `${Math.round((Number(c) * 9) / 5 + 32)} °F` : `${Number(c)} °C`),
    /** what the diver typed, as it is stored */
    lenIn: (v: string) => (v === "" || isNaN(Number(v)) ? null : imperial ? Math.round(Number(v) * FT * 10) / 10 : Number(v)),
    tempIn: (v: string) => (v === "" || isNaN(Number(v)) ? null : imperial ? Math.round((((Number(v) - 32) * 5) / 9) * 10) / 10 : Number(v)),
  };
}
type Units = ReturnType<typeof useUnits>;

interface DiveRow {
  id: string;
  site: string;
  lat: number | null;
  lon: number | null;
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
  /** still in the outbox */
  waiting?: boolean;
}

export default function Dives() {
  return <MeShell>{({ user, tally }) => <Body uid={user.id} rows={tally?.rows ?? []} />}</MeShell>;
}

function Body({ uid, rows }: { uid: string; rows: SightingRow[] }) {
  const t = useT().me;
  const units = useUnits();
  const [adding, setAdding] = useState(false);
  const [dives, setDives] = useState<DiveRow[] | null>(null);
  const [state, setState] = useState<"ok" | "device" | "error">("ok");
  const load = useCallback(async () => {
    let list: DiveRow[] | null = null;
    let from: "ok" | "device" | "error" = "ok";
    try {
      if (isOffline()) throw new Error("offline");
      if ((await sessionUid()) !== uid) throw new Error("no session"); // see sessionUid: an anonymous read answers "no dives"
      const { data, error } = await sb().from("dives").select("*").order("dived_at", { ascending: true });
      if (error) throw error;
      list = (data ?? []) as DiveRow[];
      keep(`dives:${uid}`, list);
    } catch {
      const had = await kept<DiveRow[]>(`dives:${uid}`);
      // with no signal and nothing kept yet, an empty log is the truth as far as this device knows; only a failure
      // with signal is an error worth a "try again"
      list = had?.value ?? (isOffline() || navigator.onLine === false ? [] : null);
      from = list ? "device" : "error";
    }
    // dives still waiting in the outbox belong in the log
    const have = new Set((list ?? []).map((d) => d.id));
    const waiting = (await pending(uid)).filter((i) => i.parent?.table === "dives" && !have.has(i.id)).map((i) => ({ ...(i.parent!.row as unknown as DiveRow), waiting: true }));
    const all = [...(list ?? []), ...waiting].sort((a, b) => (a.dived_at < b.dived_at ? -1 : 1));
    setDives(list || waiting.length ? all : null);
    setState(from === "error" && waiting.length ? "device" : from);
  }, [uid]);
  useEffect(() => {
    if (location.hash === "#new") setAdding(true);
    load();
    const off = onOutbox(load);
    window.addEventListener("online", load);
    return () => {
      off();
      window.removeEventListener("online", load);
    };
  }, [load]);
  const under = rows.filter((r) => r.dive_id);
  return (
    <div>
      <MeHeading title={t.dives.title} lede={t.dives.lede}>
        <div className="flex items-center gap-2">
          {/* fixed while a dive is being typed: numbers already in the form would otherwise change meaning */}
          <div className="flex" role="group" aria-label={t.dives.unitsLabel}>
            <button type="button" className="chip" aria-pressed={!units.imperial} disabled={adding} onClick={() => units.set(false)}>
              {t.dives.units.metric}
            </button>
            <button type="button" className="chip -ml-px" aria-pressed={units.imperial} disabled={adding} onClick={() => units.set(true)}>
              {t.dives.units.imperial}
            </button>
          </div>
          {!adding && (
            <button className="btn btn-solid" onClick={() => setAdding(true)}>
              + {t.dives.log}
            </button>
          )}
        </div>
      </MeHeading>
      {adding && (
        <div className="border border-ink/70 bg-card/60 p-5 sm:p-6 mb-10">
          <DiveForm units={units} onClose={() => setAdding(false)} onSaved={load} />
        </div>
      )}
      {state === "device" && <p className="text-sm text-ink-2 mb-4">{t.dives.fromDevice}</p>}
      {state === "error" && (
        <p className="text-stamp">
          {t.dives.loadError}{" "}
          <button className="underline" onClick={load}>
            {t.retry}
          </button>
        </p>
      )}
      {dives && dives.length > 0 && <Totals dives={dives} under={under} units={units} />}
      {state === "error" ? null : !dives ? (
        <p className="label text-ink-2">{t.loading}</p>
      ) : !dives.length ? (
        !adding && <p className="text-ink-2">{t.dives.empty}</p>
      ) : (
        <Log dives={dives} under={under} units={units} onChanged={load} />
      )}
    </div>
  );
}

function Totals({ dives, under, units }: { dives: DiveRow[]; under: SightingRow[]; units: Units }) {
  const lang = useLang();
  const t = useT().me;
  const minutes = dives.reduce((n, d) => n + (d.duration_min ?? 0), 0);
  const deepest = Math.max(0, ...dives.map((d) => Number(d.max_depth_m ?? 0)));
  const items: [string, string][] = [
    [t.dives.totals.dives, dives.length.toLocaleString(lang)],
    [t.dives.totals.time, t.dives.hours(minutes)],
    [t.dives.totals.deepest, units.len(deepest) ?? "—"],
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

function Log({ dives, under, units, onChanged }: { dives: DiveRow[]; under: SightingRow[]; units: Units; onChanged: () => void }) {
  const lang = useLang();
  const t = useT().me;
  const [open, setOpen] = useState<string | null>(null);
  const [around, setAround] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const numbered = dives.map((d, i) => ({ d, no: i + 1 })).reverse();
  const del = async (d: DiveRow) => {
    if (!confirm(t.dives.confirmDel)) return;
    setErr(null);
    try {
      await deleteParent("dives", d.id);
      onChanged();
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <ul className="border-t rule">
      {numbered.map(({ d, no }) => {
        const life = under.filter((r) => r.dive_id === d.id);
        const pinned = d.lat != null && d.lon != null;
        return (
          <li key={d.id} className="border-b rule">
            <button className="w-full text-left py-3 grid grid-cols-[3.5rem_1fr_auto] gap-3 items-baseline" onClick={() => setOpen(open === d.id ? null : d.id)} aria-expanded={open === d.id}>
              <span className="label text-ink-2">#{no}</span>
              <span className="min-w-0">
                <span className="font-display text-xl block truncate">{d.site}</span>
                <span className="text-sm text-ink-2">
                  {new Date(d.dived_at).toLocaleDateString(LOCALE[lang], { dateStyle: "medium" })}
                  {d.kind && d.kind !== "scuba" ? ` · ${t.dives.kind[d.kind as keyof typeof t.dives.kind]}` : ""}
                  {life.length ? ` · ${life.length} spp.` : ""}
                  {d.waiting && <span className="text-moss"> · {t.dives.waiting}</span>}
                </span>
              </span>
              <span className="text-right font-mono text-sm">
                {d.max_depth_m != null && <span>{units.len(d.max_depth_m)}</span>}
                {d.duration_min != null && <span className="text-ink-2"> · {d.duration_min}′</span>}
                {d.rating ? <span className="block text-ochre">{"★".repeat(d.rating)}</span> : null}
              </span>
            </button>
            {open === d.id && (
              <div className="pb-5 sm:pl-[4.25rem] grid gap-3">
                <p className="text-sm text-ink-2 flex flex-wrap gap-x-4">
                  {d.water_temp_c != null && <span>{units.temp(d.water_temp_c)}</span>}
                  {d.visibility_m != null && (
                    <span>
                      {t.dives.vis.replace(/\s*\(.*\)/, "")}: {units.len(d.visibility_m)}
                    </span>
                  )}
                  {d.entry && <span>{t.dives.entry[d.entry as keyof typeof t.dives.entry]}</span>}
                  {d.gas && <span>{d.gas}</span>}
                  {d.buddy && (
                    <span>
                      {t.dives.buddy}: {d.buddy}
                    </span>
                  )}
                  {pinned && <span className="font-mono">{fmtCoord(d.lon!, d.lat!)}</span>}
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
                <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
                  {pinned && (
                    <button className="link-ink text-moss" onClick={() => setAround(around === d.id ? null : d.id)} aria-expanded={around === d.id}>
                      {around === d.id ? t.dives.hideAround : `${t.dives.around} →`}
                    </button>
                  )}
                  {!d.waiting && (
                    <button className="link-ink text-ink-2 hover:text-stamp" onClick={() => del(d)}>
                      {t.dives.del}
                    </button>
                  )}
                </div>
                {err && <p className="text-sm text-stamp">{err}</p>}
                {pinned && around === d.id && (
                  <div className="mt-1">
                    <LifeNear room="dive" at={{ lat: d.lat!, lon: d.lon!, label: d.site }} radius={5} />
                  </div>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function DiveForm({ units, onClose, onSaved }: { units: Units; onClose: () => void; onSaved: () => void }) {
  const T = useT();
  const t = T.me;
  const [f, setF] = useState({
    site: "", dived_at: localNow(), kind: "scuba", max_depth_m: "", duration_min: "", water_temp_c: "", visibility_m: "", entry: "boat", gas: "", buddy: "", rating: 0, notes: "",
  });
  const [geo, setGeo] = useState<{ lat: number; lon: number } | null>(null);
  const [life, setLife] = useState<TaxonHit[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<R[] | null>(null);
  const [queued, setQueued] = useState(false);
  const entryId = useRef(newEntryId()); // one id per dive: pressing Save again after a failure cannot log it twice
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const whole = (v: string) => (v === "" || isNaN(Number(v)) ? null : Math.round(Number(v))); // the column holds whole minutes
  const picked = useMemo(() => new Map(life.map((h) => [h.inat_id, 1])), [life]);
  const toggle = (h: TaxonHit) => setLife((l) => (l.some((x) => x.inat_id === h.inat_id) ? l.filter((x) => x.inat_id !== h.inat_id) : [...l, h]));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const when = new Date(f.dived_at);
      const dived_at = (isNaN(+when) ? new Date() : when).toISOString();
      const r = await record({
        id: entryId.current,
        kind: "dive",
        title: f.site,
        parent: {
          table: "dives",
          row: {
            site: f.site, lat: geo?.lat ?? null, lon: geo?.lon ?? null, dived_at, kind: f.kind, entry: f.entry, gas: f.gas || null, buddy: f.buddy || null,
            max_depth_m: units.lenIn(f.max_depth_m), duration_min: whole(f.duration_min), water_temp_c: units.tempIn(f.water_temp_c), visibility_m: units.lenIn(f.visibility_m),
            rating: f.rating || null, notes: f.notes || null,
          },
        },
        sightings: life.map((h) => ({ taxon: h, seen_at: dived_at, place: f.site, lat: geo?.lat, lon: geo?.lon, source: "dive" as const })),
      });
      setQueued(r.queued);
      setDone([...r.rewards, { taxon: life[0] ?? { inat_id: null, sci: f.site, common: null, grp: "other", img: null, observations: null, iucn: null }, isNew: false, xp: XP.dive }]);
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
        {queued && <p className="text-sm text-moss mt-3">{T.near.offline.queued}</p>}
        <button className="btn mt-5" onClick={onClose}>
          ✕
        </button>
      </div>
    );

  return (
    <form onSubmit={save} className="grid grid-cols-1 gap-5">
      <PlaceField label={t.dives.site} place={f.site} geo={geo} onPlace={(site) => setF((cur) => ({ ...cur, site }))} onGeo={setGeo} placeholder={t.dives.sitePh} required autoFocus />
      <div className="grid sm:grid-cols-[minmax(0,1fr)_auto] gap-4 items-end">
        <label className="field">
          <span>{t.dives.date}</span>
          <input type="datetime-local" value={f.dived_at} max={localNow()} onChange={set("dived_at")} required />
        </label>
        <div className="flex gap-1 flex-wrap">
          {(["scuba", "freedive", "snorkel"] as const).map((k) => (
            <button key={k} type="button" className="chip" aria-pressed={f.kind === k} onClick={() => setF({ ...f, kind: k })}>
              {t.dives.kind[k]}
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <label className="field">
          <span>{units.imperial ? t.dives.depthFt : t.dives.depth}</span>
          <input type="number" min={0} step="0.1" inputMode="decimal" value={f.max_depth_m} onChange={set("max_depth_m")} />
        </label>
        <label className="field">
          <span>{t.dives.duration}</span>
          <input type="number" min={0} inputMode="numeric" value={f.duration_min} onChange={set("duration_min")} />
        </label>
        <label className="field">
          <span>{units.imperial ? t.dives.tempF : t.dives.temp}</span>
          <input type="number" step="0.5" inputMode="decimal" value={f.water_temp_c} onChange={set("water_temp_c")} />
        </label>
        <label className="field">
          <span>{units.imperial ? t.dives.visFt : t.dives.vis}</span>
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

      {geo ? (
        <LifeNear room="dive" at={{ ...geo, label: f.site }} onPick={toggle} picked={picked} radius={5} />
      ) : (
        <p className="text-sm text-ink-2 border border-dashed border-ink/30 px-4 py-3">{t.dives.pinFirst}</p>
      )}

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
