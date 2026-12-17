"use client";

/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useLang, useT } from "@/i18n/LangProvider";
import { lp, LOCALE } from "@/i18n/config";
import { downloadPack, lifeNear, ROOM_GROUPS, type NearAnswer, type NearGroup, type NearSpecies } from "@/lib/near";
import { radiusFor, reverseName } from "@/lib/places";
import { persist } from "@/lib/offline/db";
import PlaceField, { type Spot } from "./PlaceField";

import MapView from "@/components/me/LazyMap";

const RADII = [2, 5, 10, 25, 50];
const STORE = "nl-near-place";

interface Saved {
  label: string;
  lat: number;
  lon: number;
  radius: number;
}

function remembered(): Saved | null {
  try {
    const s = JSON.parse(localStorage.getItem(STORE) ?? "null");
    return s && Number.isFinite(s.lat) && Number.isFinite(s.lon) ? s : null;
  } catch {
    return null;
  }
}

/**
 * The species recorded around a place, group by group. In a room it carries its own place search and remembers the place
 * for every other room; inside a form (`at` given) it follows the form's pin, and with `onPick` each card adds to the log.
 */
export default function LifeNear({
  room,
  codex,
  at,
  onPick,
  picked,
  night = false,
  sounds = false,
  byMonth = false,
  radius: radius0 = 10,
  groups: only,
}: {
  room: keyof typeof ROOM_GROUPS;
  /** iNaturalist taxon id → codex slug, so a card opens the library's own sheet when there is one */
  codex?: Record<number, string>;
  at?: (Spot & { label?: string }) | null;
  onPick?: (s: NearSpecies) => void;
  /** taxon ids already in the log (with their counts, where the log counts) */
  picked?: Map<number, number>;
  night?: boolean;
  sounds?: boolean;
  byMonth?: boolean;
  radius?: number;
  /** the groups to offer instead of the room's own (a lesson about minibeasts asks for insects and arachnids) */
  groups?: readonly NearGroup[];
}) {
  const lang = useLang();
  const t = useT().near;
  const groups = (only?.length ? only : ROOM_GROUPS[room]) as readonly NearGroup[];
  const controlled = at !== undefined;
  const [place, setPlace] = useState(""); // what is in the search box
  const [named, setNamed] = useState(""); // the name that belongs to the point being shown
  const [own, setOwn] = useState<Spot | null>(null);
  const [radius, setRadius] = useState(radius0);
  const [group, setGroup] = useState<NearGroup>(groups[0]);
  const [monthOn, setMonthOn] = useState(false);
  const [month, setMonth] = useState(0);
  const [ans, setAns] = useState<NearAnswer | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  const [retry, setRetry] = useState(0);
  const [showMap, setShowMap] = useState(false);
  const [pack, setPack] = useState<{ state: "idle" | "saving" | "saved" | "failed"; pct: number }>({ state: "idle", pct: 0 });

  const geo: Spot | null = controlled ? (at ? { lat: at.lat, lon: at.lon } : null) : own;
  const label = (controlled ? at?.label : named) || (geo ? `${geo.lat.toFixed(2)}, ${geo.lon.toFixed(2)}` : "");

  // the visitor's own month, read after hydration (the server's clock may be in another month)
  useEffect(() => setMonth(new Date().getMonth() + 1), []);

  // a place in the link wins; otherwise the place last chosen in any room
  useEffect(() => {
    if (controlled) return;
    const u = new URL(window.location.href);
    const lat = Number(u.searchParams.get("lat"));
    const lon = Number(u.searchParams.get("lng"));
    if (u.searchParams.has("lat") && Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
      setOwn({ lat, lon });
      setPlace(u.searchParams.get("q") ?? "");
      setNamed(u.searchParams.get("q") ?? "");
      const r = Number(u.searchParams.get("r"));
      if (RADII.includes(r)) setRadius(r);
      const g = u.searchParams.get("g") as NearGroup | null;
      if (g && groups.includes(g)) setGroup(g);
      return;
    }
    const s = remembered();
    if (s) {
      setOwn({ lat: s.lat, lon: s.lon });
      setPlace(s.label);
      setNamed(s.label);
      if (RADII.includes(s.radius)) setRadius(s.radius);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (controlled || !own) return;
    try {
      localStorage.setItem(STORE, JSON.stringify({ label: named, lat: own.lat, lon: own.lon, radius } satisfies Saved));
    } catch {}
  }, [controlled, own, named, radius]);

  const lat = geo?.lat;
  const lon = geo?.lon;
  useEffect(() => {
    if (lat == null || lon == null) {
      setAns(null);
      setState("idle");
      return;
    }
    const ctl = new AbortController();
    setState("loading");
    lifeNear({ lat, lon, radius, group, month: byMonth && monthOn && month ? month : undefined, lang }, ctl.signal)
      .then((a) => {
        if (ctl.signal.aborted) return;
        setAns(a);
        setState("idle");
      })
      .catch(() => {
        if (ctl.signal.aborted) return;
        setAns(null);
        setState("error");
      });
    return () => ctl.abort();
  }, [lat, lon, radius, group, monthOn, month, byMonth, lang, retry]);

  useEffect(() => setPack({ state: "idle", pct: 0 }), [lat, lon, radius]);

  // the pin dragged or the map tapped: a new point, which needs its own name
  const moveSeq = useRef(0);
  const moved = async (p: Spot) => {
    const at = ++moveSeq.current;
    setOwn(p);
    setNamed("");
    setPlace("");
    const name = await reverseName(p.lat, p.lon, lang);
    if (at !== moveSeq.current || !name) return;
    setNamed(name);
    setPlace(name);
  };

  const save = async () => {
    if (!geo) return;
    setPack({ state: "saving", pct: 0 });
    try {
      persist();
      await downloadPack({ label: label || `${geo.lat}, ${geo.lon}`, lat: geo.lat, lon: geo.lon, radius }, groups, lang, (p) => setPack({ state: "saving", pct: Math.round(p * 100) }));
      setPack({ state: "saved", pct: 100 });
    } catch {
      setPack({ state: "failed", pct: 0 });
    }
  };

  // ---- songs (the Aviary) ----
  const [playing, setPlaying] = useState<number | null>(null);
  const [audio] = useState(() => (sounds && typeof Audio !== "undefined" ? new Audio() : null));
  const want = useRef<number | null>(null); // the bird most recently asked for: a slower earlier fetch must not start playing
  useEffect(() => () => audio?.pause(), [audio]);
  const play = async (id: number) => {
    if (!audio) return;
    if (playing === id) {
      audio.pause();
      want.current = null;
      return setPlaying(null);
    }
    audio.pause();
    want.current = id;
    setPlaying(id);
    const r = await fetch(`https://api.inaturalist.org/v1/observations?taxon_id=${id}&sounds=true&quality_grade=research&per_page=10&order_by=votes`).catch(() => null);
    const j = r?.ok ? await r.json().catch(() => ({ results: [] })) : { results: [] };
    const s = (j.results ?? []).flatMap((o: { sounds: { license_code?: string; file_url?: string }[] }) => o.sounds ?? []).find((x: { license_code?: string; file_url?: string }) => x.license_code && x.file_url);
    if (want.current !== id) return;
    if (!s) return setPlaying(null);
    audio.src = s.file_url;
    audio.onended = () => setPlaying(null);
    audio.play().catch(() => setPlaying(null));
  };

  const N = night;
  const chip = (on: boolean) =>
    N
      ? `px-3 py-1.5 text-sm border whitespace-nowrap transition-colors ${on ? "bg-glow text-night border-glow" : "border-[#e8e2cf33] text-[#e8e2cf] hover:border-glow"}`
      : "chip";
  const muted = N ? "text-[#c9c2a8]" : "text-ink-2";
  const date = (at: number) => new Date(at).toLocaleDateString(LOCALE[lang], { day: "numeric", month: "short", year: "numeric" });
  const gName = t.groups[group];
  const species = ans?.species ?? [];

  return (
    <section id="near" className={`scroll-mt-28 ${N ? "night px-5 sm:px-8 py-8" : onPick ? "" : "border border-ink/70 bg-card/60 px-5 sm:px-8 py-7"}`}>
      {!onPick && (
        <div className="mb-5">
          <p className={`label ${N ? "text-glow/80" : "text-ink-2"}`}>{t.kicker}</p>
          <h2 className={`font-display text-3xl mt-1 ${N ? "text-[#f1ebd8]" : ""}`}>{t.titles[room]}</h2>
          {!controlled && <p className={`mt-2 max-w-[64ch] ${muted}`}>{t.ledes[room]}</p>}
        </div>
      )}
      {onPick && geo && (
        <div className="mb-3">
          <p className="label text-ink-2">{t.titles[room]}</p>
          <p className="text-sm text-ink-2 mt-1">{room === "school" ? t.pickOne : t.ledes[room]}</p>
        </div>
      )}

      {!controlled && (
        <PlaceField
          place={place}
          geo={own}
          night={N}
          map={false}
          follow
          onPlace={setPlace}
          onGeo={(g) => {
            setOwn(g);
            setNamed(""); // until the point is named (a chosen hit names it at once, below)
          }}
          onNamed={(name) => setNamed(name)}
          onHit={(h) => {
            setNamed(h.label);
            const r = radiusFor(h.kind, h.extent);
            setRadius(RADII.reduce((best, x) => (Math.abs(x - r) < Math.abs(best - r) ? x : best), RADII[0]));
          }}
        />
      )}

      {geo && (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
            {groups.length > 1 && (
              <div className="flex gap-2 scroll-x max-w-full pb-1" role="group">
                {groups.map((g) => (
                  <button key={g} type="button" aria-pressed={group === g} className={chip(group === g)} onClick={() => setGroup(g)}>
                    {t.groups[g]}
                  </button>
                ))}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={`label ${muted}`}>{t.within}</span>
              {RADII.map((r) => (
                <button key={r} type="button" aria-pressed={radius === r} className={chip(radius === r)} onClick={() => setRadius(r)}>
                  {t.radius(r)}
                </button>
              ))}
            </div>
            {byMonth && month > 0 && (
              <button type="button" aria-pressed={monthOn} className={chip(monthOn)} onClick={() => setMonthOn((m) => !m)}>
                {t.thisMonth(t.months[month - 1])}
              </button>
            )}
          </div>

          <div className={`mt-4 text-sm ${muted}`} aria-live="polite">
            {state === "loading" && <p>{t.loading}</p>}
            {state === "error" && (
              <p>
                {t.error}{" "}
                <button type="button" className="underline" onClick={() => setRetry((n) => n + 1)}>
                  {t.retry}
                </button>
              </p>
            )}
            {state === "idle" && ans && species.length > 0 && (
              <p>
                {t.summary(species.length, Math.max(ans.total, species.length), gName, radius, label)}
                {ans.from === "kept" && <span className="block text-xs mt-1">{t.fromKept(date(ans.at))}</span>}
                {ans.from === "pack" && <span className="block text-xs mt-1">{t.fromPack(ans.packLabel ?? "", date(ans.at))}</span>}
              </p>
            )}
            {state === "idle" && ans && species.length === 0 && (
              <p>
                {t.none(gName, radius)}{" "}
                {radius < RADII[RADII.length - 1] && (
                  <button type="button" className="underline" onClick={() => setRadius(RADII[Math.min(RADII.indexOf(radius) + 1, RADII.length - 1)] ?? 50)}>
                    {t.widen}
                  </button>
                )}
              </p>
            )}
          </div>

          {species.length > 0 && (
            <ul className={`mt-4 grid gap-3 ${onPick ? "grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2" : "grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8"} ${state === "loading" ? "opacity-50" : ""}`}>
              {species.map((s) => {
                const name = s.common ?? s.sci;
                if (onPick) {
                  const n = picked?.get(s.inat_id);
                  return (
                    <li key={s.inat_id}>
                      <button
                        type="button"
                        onClick={() => onPick(s)}
                        aria-pressed={!!n}
                        className={`w-full flex items-center gap-2 p-1.5 border text-left transition-colors ${n ? "border-moss bg-moss/10" : "rule bg-card hover:border-ink"}`}
                      >
                        <span className="w-11 h-11 shrink-0 bg-paper-3 overflow-hidden">{s.img && <img src={s.img} alt="" loading="lazy" className="w-full h-full object-cover" />}</span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-sm leading-tight line-clamp-2">{name}</span>
                          {s.common && <span className="block latin text-xs text-ink-2 truncate">{s.sci}</span>}
                        </span>
                        {n ? <span className="font-display text-xl text-moss pr-1">{n > 1 ? n : "✓"}</span> : null}
                      </button>
                    </li>
                  );
                }
                return (
                  <li key={s.inat_id} className="relative">
                    <Link href={lp(lang, codex?.[s.inat_id] ? `/species/${codex[s.inat_id]}` : `/taxon/${s.inat_id}`)} className="block group">
                      <div className={`aspect-square overflow-hidden ${N ? "bg-night-2" : "bg-paper-3 border rule"}`}>
                        {s.img && <img src={s.img} alt="" loading="lazy" className={`w-full h-full object-cover ${N ? "opacity-90 group-hover:opacity-100" : ""}`} />}
                      </div>
                      <p className={`text-[0.8rem] leading-tight mt-1.5 line-clamp-2 ${N ? "text-[#efe9d6]" : "group-hover:text-moss"}`}>{name}</p>
                      <p className={`text-[0.68rem] leading-tight mt-0.5 font-mono ${muted}`}>{t.records(s.count)}</p>
                    </Link>
                    {sounds && (
                      <button
                        type="button"
                        onClick={() => play(s.inat_id)}
                        aria-label={t.play(name)}
                        aria-pressed={playing === s.inat_id}
                        className="absolute top-0 right-0 w-10 h-10 flex items-center justify-center"
                      >
                        {/* the disc keeps its size; the button around it is a full fingertip */}
                        <span aria-hidden className={`w-7 h-7 rounded-full text-sm flex items-center justify-center ${playing === s.inat_id ? "bg-glow text-night" : "bg-night/70 text-glow"}`}>
                          {playing === s.inat_id ? "■" : "♪"}
                        </span>
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          <div className={`mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm ${muted}`}>
            <button type="button" onClick={save} disabled={pack.state === "saving"} className={N ? "underline text-glow" : "link-ink text-moss"} title={t.pack.hint}>
              {pack.state === "saving" ? t.pack.saving(pack.pct) : pack.state === "saved" ? `✓ ${t.pack.saved}` : `↓ ${t.pack.save}`}
            </button>
            {pack.state === "failed" && <span className={N ? "text-glow" : "text-stamp"}>{t.pack.failed}</span>}
            <button type="button" onClick={() => setShowMap((s) => !s)} className="underline" aria-expanded={showMap}>
              {showMap ? t.hideMap : t.pinMap}
            </button>
            {!onPick && (
              <Link href={`${lp(lang, "/atlas")}?lat=${geo.lat}&lng=${geo.lon}&r=${radius}${label ? `&q=${encodeURIComponent(label)}` : ""}`} className="underline">
                {t.atlas}
              </Link>
            )}
          </div>
          {showMap && (
            <div className="mt-3">
              <MapView pick={geo} onPick={controlled ? undefined : moved} circle={{ lat: geo.lat, lon: geo.lon, radius }} height={300} />
            </div>
          )}
          <p className={`mt-3 text-xs ${muted}`}>{t.source}</p>
        </>
      )}
    </section>
  );
}
