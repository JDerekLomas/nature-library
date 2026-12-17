"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Globe from "@/components/Globe";
import { atlasTree, pathTo } from "@/lib/atlas-tree";
import { useLang, useT } from "@/i18n/LangProvider";
import { lp, LOCALE } from "@/i18n/config";
import { fmtCoord as fmt, radiusFor, searchPlaces, type PlaceHit as Hit } from "@/lib/places";
import { isSea, seaChecklist, seaNameAt, wikiFaces, type SeaSpecies } from "@/lib/sea";

interface SpeciesCount {
  count: number;
  taxon: { id: number; name: string; preferred_common_name?: string; default_photo?: { square_url: string; medium_url: string }; iconic_taxon_name?: string };
}

/** Where the Atlas is looking: a point with a radius, or an official boundary (iNaturalist place). */
interface Where {
  label: string;
  sub?: string;
  lon: number;
  lat: number;
  radius: number; // km, used when there is no boundary
  placeId?: number; // iNaturalist standard place (country / province / district)
  placeName?: string;
  country?: string; // ISO2, for the GBIF country list
  kind?: string;
  sea?: boolean; // the point is over water: ocean surveys lead, and the circle is wider
}

const PLACES: { name: string; es: string; ll: [number, number]; sea?: boolean }[] = [
  { name: "Amazon basin", es: "Cuenca amazónica", ll: [-62, -3.5] },
  { name: "Indus delta", es: "Delta del Indo", ll: [67.5, 24.4] },
  { name: "Great Barrier Reef", es: "Gran Barrera de Coral", ll: [146.5, -18] },
  { name: "Madagascar", es: "Madagascar", ll: [46.9, -19] },
  { name: "Hunza", es: "Hunza", ll: [74.66, 36.32] },
  { name: "Borneo", es: "Borneo", ll: [114, 1] },
  { name: "Serengeti", es: "Serengeti", ll: [34.8, -2.3] },
  { name: "Galápagos", es: "Galápagos", ll: [-90.5, -0.7] },
  { name: "Sargasso Sea", es: "Mar de los Sargazos", ll: [-56, 30], sea: true },
  { name: "Monterey Canyon", es: "Cañón de Monterey", ll: [-122.3, 36.7], sea: true },
  { name: "Coral Triangle", es: "Triángulo de Coral", ll: [127.5, -3.2], sea: true },
  { name: "Mariana Trench", es: "Fosa de las Marianas", ll: [142.2, 11.35], sea: true },
  { name: "Southern Ocean", es: "Océano Austral", ll: [-45, -60], sea: true },
];

const RADII = [2, 5, 10, 25, 50, 200];
// open water is surveyed thinly: the circle starts wide and can go wider
const SEA_RADII = [25, 50, 200, 500, 1000];
const SEA_START = 200;

/** The iNaturalist standard place (official boundary) at a point, at the wanted admin level. */
async function boundaryAt(lat: number, lon: number, level: 0 | 10 | 20) {
  const d = 0.01;
  const r = await fetch(`https://api.inaturalist.org/v1/places/nearby?nelat=${lat + d}&nelng=${lon + d}&swlat=${lat - d}&swlng=${lon - d}&per_page=40`).catch(() => null);
  if (!r?.ok) return null;
  const j = await r.json();
  const p = (j.results?.standard ?? []).find((x: { admin_level: number }) => x.admin_level === level);
  return p ? { id: p.id as number, name: p.display_name as string } : null;
}

export default function AtlasClient() {
  const lang = useLang();
  const t = useT().rooms.atlas;
  const TREE = useMemo(() => atlasTree(lang), [lang]);
  const [layer, setLayer] = useState(TREE.get("all")!);
  const trail = pathTo(TREE, layer.id);
  const [where, setWhere] = useState<Where | null>(null);
  const [list, setList] = useState<SpeciesCount[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [cells, setCells] = useState(0);
  const [focus, setFocus] = useState<[number, number] | null>(null);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [open, setOpen] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const [listErr, setListErr] = useState(false);
  const [retry, setRetry] = useState(0);
  // what ocean surveys have recorded in the same circle (OBIS)
  const [sea, setSea] = useState<{ total: number; species: SeaSpecies[]; more: boolean } | null>(null);
  const [seaPage, setSeaPage] = useState(1);
  const [seaErr, setSeaErr] = useState(false);
  const [faces, setFaces] = useState<Map<string, { common?: string; img?: string }>>(new Map());
  const skipSearch = useRef(false); // a place was just chosen: don't reopen the suggestions for its label
  const req = useRef(0); // latest boundary lookup wins
  // the species list depends on where (as a search scope) and what, not on the place's display label
  const scope = where ? (where.placeId ? `place_id=${where.placeId}` : `lat=${where.lat}&lng=${where.lon}&radius=${where.radius}`) : null;

  // restore a shared view from the URL
  useEffect(() => {
    const u = new URL(window.location.href);
    const lat = Number(u.searchParams.get("lat"));
    const lon = Number(u.searchParams.get("lng"));
    const l = TREE.get(u.searchParams.get("layer") ?? "");
    if (l) setLayer(l);
    if (!u.searchParams.has("lat") || !Number.isFinite(lat) || !Number.isFinite(lon)) return;
    const w: Where = {
      label: u.searchParams.get("q") ?? fmt(lon, lat),
      lon,
      lat,
      radius: Number(u.searchParams.get("r")) || 10,
      placeId: Number(u.searchParams.get("place")) || undefined,
      placeName: u.searchParams.get("pn") ?? undefined,
      country: u.searchParams.get("cc") ?? undefined,
      sea: isSea(lon, lat),
    };
    setWhere(w);
    setFocus([lon, lat]);
    if (w.sea && !u.searchParams.get("q")) seaNameAt(lat, lon).then((n) => n && setWhere((cur) => (cur && cur.lat === lat && cur.lon === lon ? { ...cur, label: n.name, sub: n.sub } : cur)));
  }, []);

  // keep the URL in step so any view can be shared
  useEffect(() => {
    const u = new URL(window.location.href);
    if (!where) {
      if (layer.id === "all") u.searchParams.delete("layer");
      else u.searchParams.set("layer", layer.id);
      window.history.replaceState(null, "", u.toString());
      return;
    }
    u.search = "";
    u.searchParams.set("q", where.label);
    u.searchParams.set("lat", where.lat.toFixed(4));
    u.searchParams.set("lng", where.lon.toFixed(4));
    if (where.placeId) {
      u.searchParams.set("place", String(where.placeId));
      if (where.placeName) u.searchParams.set("pn", where.placeName);
    } else u.searchParams.set("r", String(where.radius));
    if (where.country) u.searchParams.set("cc", where.country);
    if (layer.id !== "all") u.searchParams.set("layer", layer.id);
    window.history.replaceState(null, "", u.toString());
  }, [where, layer]);

  // species list
  useEffect(() => {
    if (!scope) return;
    const ctl = new AbortController();
    if (page === 1) setList(null);
    setListErr(false);
    const iconic = layer.inat ? `&taxon_id=${layer.inat}` : "";
    fetch(`https://api.inaturalist.org/v1/observations/species_counts?${scope}&verifiable=true&per_page=60&page=${page}${iconic}&locale=${lang}`, { signal: ctl.signal })
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      })
      .then((j) => {
        setList((prev) => {
          if (page === 1) return j.results || [];
          const have = new Set((prev ?? []).map((x) => x.taxon.id));
          return [...(prev ?? []), ...(j.results || []).filter((x: SpeciesCount) => !have.has(x.taxon.id))];
        });
        setTotal(j.total_results || 0);
      })
      .catch((e) => {
        if (e?.name === "AbortError") return;
        setListErr(true);
        setList((prev) => prev ?? []);
      });
    return () => ctl.abort();
  }, [scope, layer.inat, page, lang, retry]);

  // sea life in the same circle, from ocean surveys
  const seaScope = where && !where.placeId ? `${where.lon},${where.lat},${where.radius}` : null;
  useEffect(() => {
    if (!seaScope || !where) {
      setSea(null);
      return;
    }
    const ctl = new AbortController();
    if (seaPage === 1) setSea(null);
    setSeaErr(false);
    seaChecklist({ lon: where.lon, lat: where.lat, km: where.radius, sci: layer.sci || undefined, page: seaPage, signal: ctl.signal })
      .then(async (res) => {
        // pictures and common names first, so the list arrives already sorted into its two parts
        const f = await wikiFaces(res.species.map((x) => x.sci), lang, ctl.signal);
        setFaces((prev) => new Map([...prev, ...f]));
        setSea((prev) => (seaPage === 1 || !prev ? res : { total: res.total, more: res.more, species: [...prev.species, ...res.species.filter((x) => !prev.species.some((y) => y.aphia === x.aphia))] }));
      })
      .catch((e) => {
        if (e?.name === "AbortError") return;
        setSeaErr(true);
        setSea((prev) => prev ?? { total: 0, species: [], more: false });
      });
    return () => ctl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seaScope, layer.sci, seaPage, lang, retry]);

  // place search
  useEffect(() => {
    if (q.trim().length < 2) {
      setHits([]);
      return;
    }
    if (skipSearch.current) {
      skipSearch.current = false;
      return;
    }
    const ctl = new AbortController();
    const timer = setTimeout(() => {
      searchPlaces(q.trim(), ctl.signal, lang, t.coordinates, t.kinds).then((h) => {
        setHits(h);
        setOpen(true);
      });
    }, 280);
    return () => {
      clearTimeout(timer);
      ctl.abort();
    };
  }, [q, lang]);

  useEffect(() => {
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const goTo = useCallback(async (h: Hit) => {
    const id = ++req.current;
    setOpen(false);
    skipSearch.current = true;
    setQ(h.label);
    setPage(1);
    setSeaPage(1);
    setFocus([h.lon, h.lat]);
    const base: Where = { label: h.label, sub: h.sub, lon: h.lon, lat: h.lat, radius: radiusFor(h.kind, h.admin === undefined ? h.extent : undefined), country: h.country?.toUpperCase(), kind: h.kind };
    if (h.admin !== undefined) {
      setResolving(true);
      const b = await boundaryAt(h.lat, h.lon, h.admin);
      if (id !== req.current) return; // a newer choice was made while this one resolved
      setResolving(false);
      if (b) return setWhere({ ...base, placeId: b.id, placeName: b.name });
      base.radius = radiusFor(h.kind, h.extent);
    }
    setWhere(base);
  }, []);

  const pickPoint = async (lon: number, lat: number) => {
    ++req.current;
    setResolving(false);
    setPage(1);
    setSeaPage(1);
    const water = isSea(lon, lat);
    // keep the reader's circle when they move within land or within sea; crossing the shore resets it
    const radius = where && !where.placeId && !!where.sea === water ? where.radius : water ? SEA_START : 25;
    setWhere({ label: fmt(lon, lat), lon, lat, radius, sea: water });
    const same = (cur: Where | null) => cur && cur.lat === lat && cur.lon === lon;
    if (water) {
      // name the water (Marine Regions gazetteer)
      const n = await seaNameAt(lat, lon);
      if (n) setWhere((cur) => (same(cur) ? { ...cur!, label: n.name, sub: n.sub } : cur));
      return;
    }
    // name the spot (Photon reverse geocoding, OpenStreetMap data)
    const r = await fetch(`https://photon.komoot.io/reverse?lat=${lat}&lon=${lon}&lang=${lang === "es" ? "default" : "en"}`).catch(() => null);
    const j = r?.ok ? await r.json() : null;
    const p = j?.features?.[0]?.properties;
    if (p) setWhere((cur) => (same(cur) ? { ...cur!, label: p.name ?? p.city ?? p.county ?? p.state ?? cur!.label, sub: [p.city, p.state, p.country].filter((x: string) => x && x !== p.name).join(", "), country: p.countrycode?.toUpperCase() } : cur));
  };

  const share = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  return (
    <div className="night min-h-[calc(100vh-64px)]">
      <div className="mx-auto max-w-[1500px] px-4 sm:px-6 py-8 grid xl:grid-cols-[minmax(0,1fr)_500px] gap-8">
        <div>
          <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
            <div>
              <h1 className="font-display text-[clamp(2.4rem,5vw,4rem)] leading-none mt-1">{t.heading}</h1>
            </div>
            <p className="text-[#c9c2a8] max-w-[52ch] text-sm leading-relaxed">{t.intro(cells ? t.cells(cells.toLocaleString(LOCALE[lang])) : "")}</p>
          </div>

          {/* place search */}
          <div ref={box} className="relative mt-6 max-w-[640px]">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (hits[0]) goTo(hits[0]);
              }}
              className="flex items-center border-b border-[#e8e2cf66] focus-within:border-glow py-2"
            >
              <svg width="20" height="20" viewBox="0 0 20 20" className="text-glow shrink-0" aria-hidden>
                <path d="M10 18s6-5.2 6-10A6 6 0 0 0 4 8c0 4.8 6 10 6 10z" fill="none" stroke="currentColor" strokeWidth="1.5" />
                <circle cx="10" cy="8" r="2" fill="currentColor" />
              </svg>
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onFocus={() => hits.length && setOpen(true)}
                placeholder={t.placeholder}
                className="w-full bg-transparent outline-none px-3 font-display text-xl text-[#f1ebd8] placeholder:text-[#a9a28a]"
                aria-label={t.findAria}
              />
              {resolving && <span className="label text-glow/80 shrink-0">{t.resolving}</span>}
            </form>
            {open && hits.length > 0 && (
              <ul className="absolute z-40 mt-1 w-full bg-[#141c17] border border-[#e8e2cf33] shadow-[0_20px_40px_-20px_#000]">
                {hits.map((h, i) => (
                  <li key={`${h.lat},${h.lon},${i}`}>
                    <button onClick={() => goTo(h)} className="w-full text-left px-4 py-2.5 border-b border-[#e8e2cf14] last:border-0 hover:bg-[#1f2b23]">
                      <span className="block text-[#f1ebd8]">{h.label}</span>
                      <span className="block text-xs text-[#a9a28a]">{h.sub}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* the filter is a tree of life: each choice opens its branches beneath it */}
          <div className="mt-5 space-y-2" role="group" aria-label={t.filterAria}>
            {trail
              .filter((n) => n.children.length)
              .map((n, row) => (
                <div key={n.id} className={`flex flex-wrap items-center gap-2 ${row ? "pl-4 sm:pl-6 border-l border-glow/40 ml-1" : ""}`}>
                  {row > 0 && <span className="label text-glow/70 mr-1 !text-[0.6rem]">{n.label} ›</span>}
                  {(row === 0 ? [TREE.get("all")!, ...n.children.map((c) => TREE.get(c)!)] : n.children.map((c) => TREE.get(c)!)).map((l) => {
                    const on = l.id === layer.id;
                    const onPath = !on && trail.some((x) => x.id === l.id) && l.id !== "all";
                    return (
                      <button
                        key={l.id}
                        aria-pressed={on}
                        aria-expanded={l.children.length ? on || onPath : undefined}
                        onClick={() => {
                          setLayer(l);
                          setPage(1);
                        }}
                        title={l.sci}
                        className={`border transition-colors ${row ? "px-2.5 py-1 text-[0.82rem]" : "px-3 py-1.5 text-sm"} ${
                          on ? "bg-glow text-night border-glow" : onPath ? "border-glow text-glow" : "border-[#e8e2cf33] text-[#d8d1bb] hover:border-glow"
                        }`}
                      >
                        {l.label}
                        {l.children.length > 0 && <span className="ml-1.5 opacity-60">{on || onPath ? "▾" : "▸"}</span>}
                      </button>
                    );
                  })}
                </div>
              ))}
            {layer.sci && <p className="label text-glow/60 !text-[0.6rem] pl-1 latin normal-case">{trail.filter((n) => n.sci).map((n) => n.sci).join(" › ")}</p>}
          </div>
          <div className="max-w-[820px] mx-auto mt-4">
            <Globe gbif={layer.gbif} theme="night" step={1} ocean onPick={pickPoint} marker={where ? [where.lon, where.lat] : null} focus={focus} initial={[30, 15]} onStats={(s) => setCells(s.cells)} />
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 justify-center label text-[#a9a28a]">
            <span>{t.goTo}</span>
            {PLACES.map((p) => (
              <button
                key={p.name}
                onClick={() => {
                  ++req.current;
                  setPage(1);
                  setSeaPage(1);
                  setFocus(p.ll);
                  skipSearch.current = true;
                  setQ(lang === "es" ? p.es : p.name);
                  setWhere({ label: lang === "es" ? p.es : p.name, lon: p.ll[0], lat: p.ll[1], radius: p.sea ? SEA_START : 50, sea: p.sea });
                }}
                className="hover:text-glow"
              >
                {lang === "es" ? p.es : p.name}
              </button>
            ))}
          </div>
        </div>

        <aside className="xl:border-l border-[#e8e2cf22] xl:pl-8 min-w-0">
          {!where ? (
            <div className="xl:mt-28 text-[#c9c2a8]">
              <p className="font-display text-3xl text-[#efe9d6] leading-tight">{t.emptyTitle}</p>
              <p className="mt-3 leading-relaxed">{t.emptyText}</p>
            </div>
          ) : (
            <div>
              <p className="label text-glow/80">{fmt(where.lon, where.lat)}</p>
              <p className="font-display text-3xl mt-1 leading-tight text-[#efe9d6]">{where.label}</p>
              {where.sub && <p className="text-sm text-[#a9a28a] mt-1">{where.sub}</p>}
              {where.placeId ? (
                <p className="mt-4 text-sm text-[#c9c2a8]">
                  {t.boundary} <span className="text-glow">{where.placeName}</span>.{" "}
                  <button
                    onClick={() => {
                      setPage(1);
                      setSeaPage(1);
                      setWhere({ ...where, placeId: undefined, radius: 25 });
                    }} className="underline underline-offset-4 hover:text-glow">
                    {t.useRadius}
                  </button>
                </p>
              ) : (
                <div className="flex flex-wrap items-center gap-2 mt-4 text-sm text-[#c9c2a8]">
                  <span>{t.within}</span>
                  {(where.sea ? SEA_RADII : RADII).map((r) => (
                    <button
                      key={r}
                      onClick={() => {
                        setPage(1);
                        setSeaPage(1);
                        setWhere({ ...where, radius: r });
                      }}
                      className={`px-2 py-0.5 border ${r === where.radius ? "border-glow text-glow" : "border-[#e8e2cf33]"}`}
                    >
                      {r} km
                    </button>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap gap-x-5 gap-y-1 mt-4 text-sm">
                <button onClick={share} className="text-glow hover:underline underline-offset-4">
                  {copied ? t.copied : t.copy}
                </button>
                {where.country && (
                  <Link href={lp(lang, `/catalogue/country/${where.country.toLowerCase()}${/^taxonKey=\d+$/.test(layer.gbif) ? `?g=${layer.gbif.split("=")[1]}` : ""}`)} className="text-[#d8d1bb] hover:text-glow">
                    {t.everyInCountry}
                  </Link>
                )}
              </div>
              {(() => {
                const fromNaturalists = (
                  <div key="inat">
                  <p className="mt-5 text-sm text-[#a9a28a]">
                    {list === null ? t.reading : t.recordedHere(total.toLocaleString(LOCALE[lang]), layer.label.toLowerCase())}
                  </p>
                  {listErr && (
                    <p className="mt-3 text-sm text-[#e8b0a0]">
                      {t.listError}{" "}
                      <button onClick={() => setRetry((n) => n + 1)} className="underline underline-offset-4 hover:text-glow">
                        {t.retry}
                      </button>
                    </p>
                  )}
                  <ul className="mt-4 grid grid-cols-3 sm:grid-cols-4 xl:grid-cols-3 gap-3">
                    {(list ?? []).map((s) => (
                      <li key={s.taxon.id}>
                        <Link href={lp(lang, `/taxon/${s.taxon.id}`)} className="group block">
                          <div className="aspect-square overflow-hidden bg-night-2">
                            {s.taxon.default_photo && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={s.taxon.default_photo.medium_url} alt="" loading="lazy" className="w-full h-full object-cover opacity-90 group-hover:opacity-100 group-hover:scale-105 transition duration-500" />
                            )}
                          </div>
                          <p className="text-[0.8rem] leading-tight mt-1.5 text-[#efe9d6] line-clamp-2">{s.taxon.preferred_common_name || s.taxon.name}</p>
                          <p className="font-mono text-[0.6rem] text-[#a9a28a]">{s.count.toLocaleString(LOCALE[lang])} obs.</p>
                        </Link>
                      </li>
                    ))}
                  </ul>
                  {list && list.length < total && (
                    <button onClick={() => setPage((p) => p + 1)} className="mt-6 w-full border border-[#e8e2cf33] py-2.5 text-sm text-[#d8d1bb] hover:border-glow hover:text-glow">
                      {t.more(Math.min(60, total - list.length), total.toLocaleString(LOCALE[lang]))}
                    </button>
                  )}
                  </div>
                );
                const seaKm = where.radius.toLocaleString(LOCALE[lang]);
                const widen = SEA_RADII.find((r) => r > where.radius);
                const fromSurveys = !where.placeId && (sea === null || sea.species.length > 0 || seaErr || where.sea) && (
                  <div key="sea" className={where.sea ? "" : "mt-10 pt-8 border-t border-[#e8e2cf22]"}>
                    <p className="mt-5 text-sm text-[#a9a28a]">{sea === null ? t.seaReading : sea.species.length ? t.seaRecorded(sea.total.toLocaleString(LOCALE[lang]), seaKm) : t.seaNone(seaKm)}</p>
                    {sea !== null && sea.species.length > 0 && <p className="mt-1 text-xs text-[#8f8973]">{t.seaSource}</p>}
                    {seaErr && (
                      <p className="mt-3 text-sm text-[#e8b0a0]">
                        {t.seaError}{" "}
                        <button onClick={() => setRetry((n) => n + 1)} className="underline underline-offset-4 hover:text-glow">
                          {t.retry}
                        </button>
                      </p>
                    )}
                    {sea !== null && !sea.species.length && !seaErr && widen && (
                      <button
                        onClick={() => {
                          setPage(1);
                          setSeaPage(1);
                          setWhere({ ...where, radius: widen });
                        }}
                        className="mt-3 border border-[#7fd0e066] px-3 py-1.5 text-sm text-[#9fdcea] hover:border-[#9fdcea]"
                      >
                        {t.seaWiden(widen.toLocaleString(LOCALE[lang]))}
                      </button>
                    )}
                    {/* animals with a picture as plates; the plankton and the rest as a plain list beneath */}
                    <ul className="mt-4 grid grid-cols-3 sm:grid-cols-4 xl:grid-cols-3 gap-3">
                      {(sea?.species ?? [])
                        .filter((sp) => faces.get(sp.sci)?.img)
                        .map((sp) => {
                          const f = faces.get(sp.sci)!;
                          return (
                            <li key={sp.aphia}>
                              <Link href={lp(lang, `/name/${encodeURIComponent(sp.sci.replace(/ /g, "_"))}`)} className="group block">
                                <div className="aspect-square overflow-hidden bg-[#0f1c22]">
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={f.img}
                                    alt=""
                                    loading="lazy"
                                    // a picture that will not load sends its species down to the plain list
                                    onError={() => setFaces((m) => new Map(m).set(sp.sci, { ...m.get(sp.sci), img: undefined }))}
                                    className="w-full h-full object-cover opacity-90 group-hover:opacity-100 group-hover:scale-105 transition duration-500"
                                  />
                                </div>
                                <p className="text-[0.8rem] leading-tight mt-1.5 text-[#efe9d6] line-clamp-2">{f.common ?? <i>{sp.sci}</i>}</p>
                                {f.common && <p className="text-[0.7rem] leading-tight text-[#a9a28a] italic truncate">{sp.sci}</p>}
                                <p className="font-mono text-[0.6rem] text-[#a9a28a]">{t.seaRecords(sp.records.toLocaleString(LOCALE[lang]))}</p>
                              </Link>
                            </li>
                          );
                        })}
                    </ul>
                    <ul className="mt-5 border-t border-[#7fd0e01f]">
                      {(sea?.species ?? [])
                        .filter((sp) => !faces.get(sp.sci)?.img)
                        .map((sp) => (
                          <li key={sp.aphia} className="border-b border-[#7fd0e01f]">
                            <Link href={lp(lang, `/name/${encodeURIComponent(sp.sci.replace(/ /g, "_"))}`)} className="flex items-baseline gap-3 py-1.5 group">
                              <span className="min-w-0 flex-1 truncate text-[0.88rem] text-[#e6dfca] group-hover:text-[#9fdcea]">
                                {faces.get(sp.sci)?.common ? `${faces.get(sp.sci)!.common} · ` : ""}
                                <i>{sp.sci}</i>
                              </span>
                              <span className="label !text-[0.55rem] text-[#7fb9c6] shrink-0">{sp.group}</span>
                              <span className="font-mono text-[0.6rem] text-[#a9a28a] shrink-0 w-14 text-right">{sp.records.toLocaleString(LOCALE[lang])}</span>
                            </Link>
                          </li>
                        ))}
                    </ul>
                    {sea?.more && (
                      <button onClick={() => setSeaPage((n) => n + 1)} className="mt-6 w-full border border-[#7fd0e044] py-2.5 text-sm text-[#bfe6ee] hover:border-[#9fdcea]">
                        {t.seaMore}
                      </button>
                    )}
                  </div>
                );
                return where.sea ? [fromSurveys, <div key="gap" className="mt-10 pt-2 border-t border-[#e8e2cf22]" />, fromNaturalists] : [fromNaturalists, fromSurveys];
              })()}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
