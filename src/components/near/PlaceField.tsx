"use client";

import { useEffect, useRef, useState } from "react";
import { useLang, useT } from "@/i18n/LangProvider";
import { fmtCoord, parseCoord, reverseName, searchPlaces, type PlaceHit } from "@/lib/places";
import { isOffline } from "@/lib/offline/db";

import MapView from "@/components/me/LazyMap";

export interface Spot {
  lat: number;
  lon: number;
}

/** The device's position, rounded to about 100 m. Rejects with "denied", "none" or "failed". */
export function position(): Promise<Spot> {
  return new Promise((res, rej) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return rej(new Error("none"));
    const ok = (p: GeolocationPosition) => res({ lat: Math.round(p.coords.latitude * 1000) / 1000, lon: Math.round(p.coords.longitude * 1000) / 1000 });
    navigator.geolocation.getCurrentPosition(
      ok,
      (e) => {
        if (e.code === e.PERMISSION_DENIED) return rej(new Error("denied"));
        // a precise fix can take longer than a phone under trees will give; a coarse one is far better than none
        navigator.geolocation.getCurrentPosition(ok, () => rej(new Error("failed")), { timeout: 15000, enableHighAccuracy: false, maximumAge: 600000 });
      },
      { timeout: 12000, enableHighAccuracy: true, maximumAge: 60000 }
    );
  });
}

/**
 * Where: a place found by name (town, reef, reserve, dive site), the device's own position, or a pin on a map.
 * The name and the point are separate on purpose: a dive site may be named by hand and pinned by GPS.
 */
export default function PlaceField({
  label,
  place,
  geo,
  onPlace,
  onGeo,
  onHit,
  onNamed,
  follow = false,
  placeholder,
  required,
  autoFocus,
  map = true,
  night = false,
}: {
  label?: string;
  place: string;
  geo: Spot | null;
  onPlace: (name: string) => void;
  onGeo: (geo: Spot | null) => void;
  /** the chosen search result, for callers that want its kind or extent */
  onHit?: (hit: PlaceHit) => void;
  /** a point (the device's position, a pin) was given a name by looking it up; "" when nothing answered */
  onNamed?: (name: string, at: Spot) => void;
  /** the name always follows the point (a room's panel); off, a name the reader typed is kept (a dive site named by hand, pinned by GPS) */
  follow?: boolean;
  placeholder?: string;
  required?: boolean;
  autoFocus?: boolean;
  map?: boolean;
  night?: boolean;
}) {
  const lang = useLang();
  const T = useT();
  const t = T.near;
  const [hits, setHits] = useState<PlaceHit[]>([]);
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const [showMap, setShowMap] = useState(false);
  const [locating, setLocating] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const typed = useRef<string | null>(null); // the text the reader last typed: only that is searched for, never a name filled in for them
  const auto = useRef(false); // the current name was filled in by us, so a new pin may replace it
  const seq = useRef(0); // every choice, keystroke and pin bumps this; a slower answer to an older one is dropped
  const box = useRef<HTMLDivElement>(null);
  const placeRef = useRef(place);
  placeRef.current = place;

  useEffect(() => {
    if (typed.current !== place) return;
    const q = place.trim();
    if (q.length < 3) {
      setHits([]);
      return;
    }
    if (isOffline() && !parseCoord(q)) {
      setHits([]);
      setNote(t.offlineSearch);
      return;
    }
    const ctl = new AbortController();
    const timer = setTimeout(() => {
      searchPlaces(q, ctl.signal, lang, T.rooms.atlas.coordinates, T.rooms.atlas.kinds)
        .then((h) => {
          if (ctl.signal.aborted) return;
          setHits(h);
          setHi(0);
          setOpen(true);
        })
        .catch(() => {});
    }, 300);
    return () => {
      clearTimeout(timer);
      ctl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place, lang]);

  useEffect(() => {
    const close = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const choose = (h: PlaceHit) => {
    seq.current++;
    typed.current = null;
    auto.current = false;
    setOpen(false);
    setHits([]);
    setNote(null);
    onPlace(h.label);
    onGeo({ lat: +h.lat.toFixed(4), lon: +h.lon.toFixed(4) });
    onHit?.(h);
  };

  // name a point we were given, unless the reader has already named the place themselves
  const nameIt = async (p: Spot, at: number) => {
    const mine = () => !follow && placeRef.current.trim() && !auto.current;
    if (mine()) return;
    if (follow) {
      // the old name belongs to the old point
      typed.current = null;
      auto.current = true;
      onPlace("");
    }
    const name = isOffline() ? "" : await reverseName(p.lat, p.lon, lang);
    if (at !== seq.current || mine()) return;
    onNamed?.(name, p);
    if (!name) return;
    typed.current = null;
    auto.current = true;
    onPlace(name);
  };
  const pinned = (p: Spot) => {
    onGeo(p);
    nameIt(p, ++seq.current);
  };

  const here = async () => {
    const at = ++seq.current;
    setLocating(true);
    setNote(null);
    try {
      const p = await position();
      // a fix can take many seconds: if the reader chose or typed a place meanwhile, theirs stands
      if (at !== seq.current) return;
      pinned(p);
    } catch (e) {
      const why = (e as Error).message;
      setNote(why === "denied" ? t.geoDenied : why === "none" ? t.geoNone : t.geoFailed);
    } finally {
      setLocating(false);
    }
  };

  const tone = night ? "bg-night-2 border-[#e8e2cf44] text-[#f1ebd8] placeholder:text-[#c9c2a8]/60" : "bg-card border-ink/60";
  const btn = night ? "border border-[#e8e2cf55] text-[#f1ebd8] hover:bg-glow hover:text-night hover:border-glow px-3 py-2 text-sm inline-flex items-center gap-1.5" : "btn !px-3 !text-sm";

  return (
    <div ref={box} className={night ? "" : "field"}>
      {label && <span className={night ? "label text-glow/80 block mb-1.5" : undefined}>{label}</span>}
      <div className="flex gap-2">
        <div className="relative flex-1 min-w-0">
          <input
            value={place}
            required={required}
            autoFocus={autoFocus}
            onChange={(e) => {
              seq.current++;
              typed.current = e.target.value;
              auto.current = false;
              setNote(null);
              onPlace(e.target.value);
            }}
            onFocus={() => hits.length && setOpen(true)}
            onKeyDown={(e) => {
              // Enter in a search box means "search", never "save the whole form"
              if (e.key === "Enter" && (!open || !hits.length)) return e.preventDefault();
              if (!open || !hits.length) return;
              if (e.key === "ArrowDown") (e.preventDefault(), setHi((i) => Math.min(i + 1, hits.length - 1)));
              else if (e.key === "ArrowUp") (e.preventDefault(), setHi((i) => Math.max(i - 1, 0)));
              else if (e.key === "Enter") (e.preventDefault(), choose(hits[hi]));
              else if (e.key === "Escape") setOpen(false);
            }}
            placeholder={placeholder ?? t.placePh}
            aria-label={label ?? t.place}
            role="combobox"
            aria-expanded={open}
            autoComplete="off"
            className={`w-full border px-3 py-2.5 outline-none focus:border-moss text-[1.02rem] ${tone}`}
          />
          {open && hits.length > 0 && (
            <ul role="listbox" className="absolute z-40 mt-1 w-full max-h-[320px] overflow-auto bg-card text-ink border border-ink/70 shadow-[0_18px_40px_-20px_#0006]">
              {hits.map((h, i) => (
                <li key={`${h.lat},${h.lon},${h.label}`} role="option" aria-selected={i === hi}>
                  <button type="button" onMouseEnter={() => setHi(i)} onClick={() => choose(h)} className={`w-full px-3 py-2 text-left border-b rule last:border-0 ${i === hi ? "bg-paper-2" : ""}`}>
                    <span className="block leading-tight">{h.label}</span>
                    {h.sub && <span className="block text-xs text-ink-2 mt-0.5 normal-case tracking-normal font-serif">{h.sub}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <button type="button" onClick={here} disabled={locating} className={`${btn} shrink-0`} aria-label={t.here} title={t.here}>
          ⌖ <span className="hidden sm:inline">{locating ? t.locating : t.here}</span>
        </button>
        {map && (
          <button type="button" onClick={() => setShowMap((s) => !s)} className={`${btn} shrink-0 ${geo && !night ? "!border-moss text-moss" : ""}`} aria-expanded={showMap} aria-label={showMap ? t.hideMap : t.pinMap} title={showMap ? t.hideMap : t.pinMap}>
            {geo ? "✓" : "◎"} <span className="hidden sm:inline">{showMap ? t.hideMap : t.pinMap}</span>
          </button>
        )}
      </div>
      {note && <small className={`block text-xs mt-1.5 normal-case tracking-normal font-serif ${night ? "text-glow" : "text-stamp"}`}>{note}</small>}
      {showMap && (
        <div className="mt-2">
          <MapView pick={geo} onPick={pinned} height={260} />
          <small className={`block text-xs mt-1 normal-case tracking-normal font-serif ${night ? "text-[#c9c2a8]" : "text-ink-2"}`}>{t.pinHint}</small>
        </div>
      )}
      {geo && !showMap && (
        <small className={`flex items-center gap-2 text-xs mt-1.5 normal-case tracking-normal font-mono ${night ? "text-glow/80" : "text-moss"}`}>
          {fmtCoord(geo.lon, geo.lat)}
          <button type="button" onClick={() => onGeo(null)} className="underline font-serif" aria-label={t.clear}>
            {t.clear}
          </button>
        </small>
      )}
    </div>
  );
}
