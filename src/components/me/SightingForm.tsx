"use client";

/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import { useT } from "@/i18n/LangProvider";
import { useUser, uploadPhoto } from "@/lib/me/session";
import { addSightings, locate, localNow, type Reward as R, type Taxon } from "@/lib/me/actions";
import TaxonPicker from "./TaxonPicker";
import Reward from "./Reward";

/** One sighting: what, when, where, how many. The species can come from the page it was opened on. */
export default function SightingForm({
  taxon: given,
  source = "journal",
  photo,
  onClose,
}: {
  taxon?: Taxon;
  source?: "journal" | "identify";
  photo?: Blob | null;
  onClose?: () => void;
}) {
  const t = useT().me;
  const user = useUser();
  const [taxon, setTaxon] = useState<Taxon | undefined>(given);
  const [when, setWhen] = useState(localNow());
  const [place, setPlace] = useState("");
  const [geo, setGeo] = useState<{ lat: number; lon: number } | null>(null);
  const [count, setCount] = useState("");
  const [notes, setNotes] = useState("");
  const [file, setFile] = useState<Blob | null>(photo ?? null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<R[] | null>(null);

  const here = async () => {
    try {
      const p = await locate();
      setGeo({ lat: p.lat, lon: p.lon });
      if (p.place && !place) setPlace(p.place);
    } catch {
      setErr(null);
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taxon) return setErr(t.form.pick);
    if (!user) return;
    setBusy(true);
    setErr(null);
    try {
      const photo_url = file ? await uploadPhoto(file, user.id) : null;
      const r = await addSightings([
        { taxon, seen_at: new Date(when).toISOString(), place, lat: geo?.lat, lon: geo?.lon, count: count ? Number(count) : null, notes, photo_url, source },
      ]);
      setDone(r);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (done)
    return (
      <div>
        <Reward rewards={done} />
        <div className="mt-5 flex gap-3">
          <button
            className="btn"
            onClick={() => {
              setDone(null);
              setTaxon(given);
              setCount("");
              setNotes("");
              setFile(null);
            }}
          >
            {t.form.again}
          </button>
          {onClose && (
            <button className="btn" onClick={onClose}>
              ✕
            </button>
          )}
        </div>
      </div>
    );

  return (
    <form onSubmit={save} className="grid gap-4">
      {!given && (
        <label className="field">
          <span>{t.form.species}</span>
          <TaxonPicker onPick={setTaxon} placeholder={t.form.speciesPh} autoFocus />
        </label>
      )}
      {taxon && !given && (
        <div className="flex items-center gap-3 -mt-1">
          {taxon.img && <img src={taxon.img} alt="" className="w-12 h-12 object-cover border rule" />}
          <p className="leading-tight">
            {taxon.common ?? taxon.sci} <span className="block latin text-sm text-ink-2">{taxon.sci}</span>
          </p>
        </div>
      )}
      <div className="grid sm:grid-cols-[1fr_120px] gap-4">
        <label className="field">
          <span>{t.form.when}</span>
          <input type="datetime-local" value={when} max={localNow()} onChange={(e) => setWhen(e.target.value)} required />
        </label>
        <label className="field">
          <span>{t.form.count}</span>
          <input type="number" min={1} inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} placeholder="1" />
        </label>
      </div>
      <div className="field">
        <span>{t.form.where}</span>
        <div className="flex gap-2">
          <input value={place} onChange={(e) => setPlace(e.target.value)} placeholder={t.form.wherePh} className="flex-1" />
          <button type="button" onClick={here} className="btn !px-3 shrink-0 !text-sm" aria-label={t.form.here} title={t.form.here}>
            {geo ? "✓" : "⌖"} <span className="hidden sm:inline">{geo ? t.form.located : t.form.here}</span>
          </button>
        </div>
      </div>
      <label className="field">
        <span>{t.form.notes}</span>
        <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t.form.notesPh} />
      </label>
      <label className="field">
        <span>{t.form.photo}</span>
        {photo && file === photo ? (
          <span className="flex items-center gap-3 text-sm normal-case tracking-normal font-serif">
            <img src={URL.createObjectURL(photo)} alt="" className="w-14 h-14 object-cover border rule" />
            <button type="button" className="link-ink" onClick={() => setFile(null)}>
              ✕
            </button>
          </span>
        ) : (
          <input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="!p-1.5 text-sm" />
        )}
        <small className="block text-xs text-ink-2 mt-1">{t.form.photoNote}</small>
      </label>
      {err && <p className="text-sm text-stamp">{err}</p>}
      <div className="flex gap-3">
        <button type="submit" disabled={busy || !taxon} className="btn btn-solid">
          {busy ? t.form.saving : t.form.save}
        </button>
        {onClose && (
          <button type="button" onClick={onClose} className="btn">
            {t.form.cancel}
          </button>
        )}
      </div>
    </form>
  );
}
