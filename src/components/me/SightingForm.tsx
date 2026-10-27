"use client";

/* eslint-disable @next/next/no-img-element */
import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useLang, useT } from "@/i18n/LangProvider";
import { lp } from "@/i18n/config";
import { useUser, uploadPhoto } from "@/lib/me/session";
import { addSightings, locate, localNow, type Reward as R, type Taxon } from "@/lib/me/actions";
import TaxonPicker from "./TaxonPicker";
import Reward from "./Reward";

const MapView = dynamic(() => import("./MapView"), { ssr: false });

/** Place name for a point, in the reader's language. */
async function placeName(lat: number, lon: number, lang: string) {
  try {
    const r = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=${lang}`);
    const j = await r.json();
    return [j.locality || j.city, j.principalSubdivision, j.countryName].filter(Boolean).join(", ");
  } catch {
    return "";
  }
}

/**
 * One find, photograph first: the photo's own location and time fill the form (then the photo is re-saved without them),
 * the species comes from a search (or from the page it was opened on), and the place can be pinned on a map.
 */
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
  const lang = useLang();
  const t = useT().me;
  const c = t.camera;
  const user = useUser();
  const fileInput = useRef<HTMLInputElement>(null);
  const [taxon, setTaxon] = useState<Taxon | undefined>(given);
  const [when, setWhen] = useState(localNow());
  const [place, setPlace] = useState("");
  const [geo, setGeo] = useState<{ lat: number; lon: number } | null>(null);
  const [count, setCount] = useState("");
  const [notes, setNotes] = useState("");
  const [file, setFile] = useState<Blob | null>(photo ?? null);
  const [exifNote, setExifNote] = useState<string | null>(null);
  const [showMap, setShowMap] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<R[] | null>(null);
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  // read where and when the photo was taken, before the upload strips it
  const readPhoto = async (f: Blob) => {
    setExifNote(null);
    try {
      const exifr = (await import("exifr")).default;
      const x = await exifr.parse(f, { gps: true, pick: ["DateTimeOriginal", "CreateDate", "latitude", "longitude"] });
      const notes: string[] = [];
      const d: Date | undefined = x?.DateTimeOriginal ?? x?.CreateDate;
      if (d instanceof Date && !isNaN(+d) && +d <= Date.now()) {
        setWhen(localNow(d));
        notes.push(c.dated);
      }
      if (typeof x?.latitude === "number" && typeof x?.longitude === "number") {
        const p = { lat: +x.latitude.toFixed(4), lon: +x.longitude.toFixed(4) };
        setGeo(p);
        const name = await placeName(p.lat, p.lon, lang);
        if (name) setPlace((cur) => cur || name);
        notes.unshift(c.located(name));
      } else notes.push(c.noGps);
      setExifNote(notes.join(" · "));
    } catch {
      setExifNote(c.noGps);
    }
  };
  useEffect(() => {
    if (photo) readPhoto(photo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pick = async (f: File | undefined | null) => {
    if (!f) return;
    setFile(f);
    readPhoto(f);
  };

  const here = async () => {
    try {
      const p = await locate();
      setGeo({ lat: p.lat, lon: p.lon });
      if (p.place && !place) setPlace(p.place);
    } catch {}
  };

  const pinned = async (p: { lat: number; lon: number }) => {
    setGeo(p);
    const name = await placeName(p.lat, p.lon, lang);
    if (name) setPlace(name);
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
              setExifNote(null);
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
    <form onSubmit={save} className="grid gap-5">
      {/* the photograph */}
      <div>
        <input ref={fileInput} type="file" accept="image/*,.heic,.heif" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
        {preview ? (
          <div className="flex gap-4 items-start">
            <img src={preview} alt="" className="w-28 h-28 sm:w-36 sm:h-36 object-cover border border-ink/60" />
            <div className="min-w-0">
              <button type="button" onClick={() => fileInput.current?.click()} className="link-ink text-sm">
                {c.retake}
              </button>
              {exifNote && <p className="text-sm text-moss mt-2 leading-snug">{exifNote}</p>}
              <p className="text-xs text-ink-2 mt-2 leading-snug">{c.stripped}</p>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            className="w-full border-2 border-dashed border-ink/40 hover:border-moss bg-card/60 py-7 flex flex-col items-center gap-2 transition-colors"
          >
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="text-moss" aria-hidden>
              <path d="M3 8h3l2-3h8l2 3h3v11H3z" strokeLinejoin="round" />
              <circle cx="12" cy="13" r="3.5" />
            </svg>
            <span className="font-display text-xl">{c.take}</span>
          </button>
        )}
      </div>

      {/* what it was */}
      {!given && (
        <div className="field">
          <span>{c.whatIsIt}</span>
          <TaxonPicker onPick={setTaxon} placeholder={t.form.speciesPh} />
          <Link href={lp(lang, "/identify")} className="text-xs link-ink mt-1.5 inline-block normal-case tracking-normal font-serif text-ink-2">
            {c.unsure}
          </Link>
        </div>
      )}
      {taxon && !given && (
        <div className="flex items-center gap-3 -mt-2">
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

      {/* where */}
      <div className="field">
        <span>{t.form.where}</span>
        <div className="flex gap-2">
          <input value={place} onChange={(e) => setPlace(e.target.value)} placeholder={t.form.wherePh} className="flex-1 min-w-0" />
          <button type="button" onClick={here} className="btn !px-3 shrink-0 !text-sm" aria-label={t.form.here} title={t.form.here}>
            ⌖ <span className="hidden sm:inline">{t.form.here}</span>
          </button>
          <button type="button" onClick={() => setShowMap((s) => !s)} className={`btn !px-3 shrink-0 !text-sm ${geo ? "!border-moss text-moss" : ""}`}>
            {geo ? "✓" : "◎"} <span className="hidden sm:inline">{showMap ? c.hideMap : c.showMap}</span>
          </button>
        </div>
        {showMap && (
          <div className="mt-2">
            <MapView pick={geo} onPick={pinned} height={260} />
            <small className="block text-xs text-ink-2 mt-1 normal-case tracking-normal font-serif">{c.pin}</small>
          </div>
        )}
        {geo && !showMap && (
          <small className="block text-xs text-moss mt-1 normal-case tracking-normal font-serif">
            {geo.lat.toFixed(3)}, {geo.lon.toFixed(3)}
          </small>
        )}
      </div>

      <label className="field">
        <span>{t.form.notes}</span>
        <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t.form.notesPh} />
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
