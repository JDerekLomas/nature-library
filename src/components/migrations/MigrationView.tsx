"use client";

// One species through the year: GBIF records month by month on a globe, the journeys of tagged animals over
// them, a month bar that is also the record count, and a chart of where each month's records fall by latitude.
import { useEffect, useMemo, useRef, useState } from "react";
import MotionGlobe, { loadMonth, type MotionTrack } from "./MotionGlobe";
import { useLang, useT } from "@/i18n/LangProvider";
import { LOCALE } from "@/i18n/config";

interface TrackFile {
  sci: string;
  tracks: { id: string; tag: string; pts: [number, number, string][] }[];
  sources: { title: string; citation: string; licence: string; url: string; individuals?: number }[];
}

export const TRACK_COLORS = ["#8fe0c8", "#f2a87e", "#9fc6f5", "#e9d27a", "#d7a4e8", "#f08fa0", "#a8e08f", "#ffd9b0"];
const RAD = Math.PI / 180;
const DAY = 86400000;

function km(a: [number, number], b: [number, number]) {
  const s = Math.sin(((b[1] - a[1]) * RAD) / 2) ** 2 + Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin(((b[0] - a[0]) * RAD) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(s));
}

/** The greatest distance between any two fixes of one animal (sampled: tracks hold at most a few hundred fixes). */
function span(pts: [number, number, string][]) {
  const step = Math.max(1, Math.floor(pts.length / 120));
  let best = 0;
  for (let i = 0; i < pts.length; i += step) for (let j = i + step; j < pts.length; j += step) best = Math.max(best, km([pts[i][0], pts[i][1]], [pts[j][0], pts[j][1]]));
  return best;
}

export default function MigrationView({ sci, gbifKey, trackFile }: { sci: string; gbifKey: number | null; trackFile: string | null }) {
  const lang = useLang();
  const t = useT().migrations;
  const [key, setKey] = useState<number | null>(gbifKey);
  const [months, setMonths] = useState<(Float32Array | null)[]>(() => Array(12).fill(null));
  const [loaded, setLoaded] = useState(0);
  const [counts, setCounts] = useState<number[] | null>(null);
  const [file, setFile] = useState<TrackFile | null>(null);
  const [failed, setFailed] = useState(false);
  const [pos, setPos] = useState(() => new Date().getMonth() + 0.5);
  const [playing, setPlaying] = useState(false);
  const [focus, setFocus] = useState<[number, number] | null>(null);
  const started = useRef(false);

  // the species' GBIF key, when the register could not settle it
  useEffect(() => {
    if (key) return;
    fetch(`https://api.gbif.org/v1/species/match?name=${encodeURIComponent(sci)}&kingdom=Animalia`)
      .then((r) => r.json())
      .then((j) => j.usageKey && j.matchType !== "NONE" && j.rank === "SPECIES" && setKey(j.acceptedUsageKey ?? j.usageKey))
      .catch(() => {});
  }, [key, sci]);

  // twelve monthly layers, this month first
  useEffect(() => {
    if (!key) return;
    const ctl = new AbortController();
    const now = new Date().getMonth();
    (async () => {
      for (let k = 0; k < 12; k++) {
        const m = (now + k) % 12;
        try {
          const pts = await loadMonth(key, m + 1, ctl.signal);
          if (ctl.signal.aborted) return;
          setMonths((prev) => {
            const next = [...prev];
            next[m] = pts;
            return next;
          });
          setLoaded((n) => n + 1);
        } catch (e) {
          if ((e as Error)?.name === "AbortError") return;
          setFailed(true);
        }
      }
    })();
    fetch(`https://api.gbif.org/v1/occurrence/search?taxonKey=${key}&limit=0&facet=month&facetLimit=12&hasCoordinate=true`, { signal: ctl.signal })
      .then((r) => r.json())
      .then((j) => {
        const c = Array(12).fill(0);
        for (const f of j.facets?.[0]?.counts ?? []) c[Number(f.name) - 1] = f.count;
        setCounts(c);
      })
      .catch(() => {});
    return () => ctl.abort();
  }, [key]);

  // tagged animals
  useEffect(() => {
    if (!trackFile) return;
    fetch(`/migrations/tracks/${trackFile}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && setFile(j))
      .catch(() => {});
  }, [trackFile]);

  const tracks: MotionTrack[] = useMemo(
    () =>
      (file?.tracks ?? []).map((tr, i) => {
        // days are counted from 1 January of the year of the first fix and run on from there,
        // so a journey that crosses New Year stays in one piece
        const origin = Date.UTC(new Date(tr.pts[0][2]).getUTCFullYear(), 0, 1);
        return {
          color: TRACK_COLORS[i % TRACK_COLORS.length],
          label: tr.id,
          pts: tr.pts.map((p) => [p[0], p[1], (Date.parse(p[2]) - origin) / DAY] as [number, number, number]),
        };
      }),
    [file]
  );

  // face the middle of what there is to see: the journeys if there are any, else the records
  useEffect(() => {
    let x = 0, y = 0, z = 0;
    const add = (lon: number, lat: number, w: number) => {
      x += w * Math.cos(lat * RAD) * Math.cos(lon * RAD);
      y += w * Math.cos(lat * RAD) * Math.sin(lon * RAD);
      z += w * Math.sin(lat * RAD);
    };
    if (tracks.length) for (const tr of tracks) for (const p of tr.pts) add(p[0], p[1], 1);
    else if (loaded === 12) for (const m of months) if (m) for (let i = 0; i < m.length; i += 3) add(m[i], m[i + 1], 0.3 + m[i + 2]);
    else return;
    if (!x && !y && !z) return;
    setFocus([Math.atan2(y, x) / RAD, Math.atan2(z, Math.hypot(x, y)) / RAD]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tracks, loaded === 12]);

  // start turning the year once there is a year to turn
  useEffect(() => {
    if (started.current) return;
    if (loaded === 12 || (tracks.length > 0 && (!key || loaded >= 3))) {
      started.current = true;
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(true);
    }
  }, [loaded, tracks, key]);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(100, now - last);
      last = now;
      setPos((p) => (p + (dt / 1000) * 0.55) % 12); // a year in about 22 seconds
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  const month = Math.floor(pos) % 12;
  const maxCount = Math.max(1, ...(counts ?? [1]));
  const total = counts?.reduce((a, b) => a + b, 0) ?? null;

  // where each month's records fall by latitude: 5° bands, each month scaled to its own busiest band
  const bands = useMemo(() => {
    if (loaded < 12) return null;
    return months.map((m) => {
      const b = new Float32Array(36);
      // GBIF's colour classes step by powers of ten, so a red cell stands for about a thousand times a yellow one
      if (m) for (let i = 0; i < m.length; i += 3) b[Math.min(35, Math.max(0, Math.floor((90 - m[i + 1]) / 5)))] += Math.pow(10, m[i + 2] * 3);
      const top = Math.max(...b);
      return top ? Array.from(b, (v) => v / top) : Array(36).fill(0);
    });
  }, [months, loaded]);

  return (
    <div>
      <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)] gap-8 lg:gap-12 items-start">
        <div className="min-w-0">
          <div className="relative max-w-[680px] mx-auto">
            <MotionGlobe months={months} tracks={tracks} t={pos} focus={focus} />
            {key && loaded < 1 && !failed && <p className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 label text-glow">{t.loading}</p>}
          </div>
          {/* the month bar: each column is that month's share of the records, and a button to go there */}
          <div className="mt-5 flex items-end gap-3 max-w-[680px] mx-auto">
            <button
              onClick={() => setPlaying((p) => !p)}
              aria-label={playing ? t.pause : t.play}
              className="shrink-0 w-11 h-11 border border-[#e8e2cf55] text-[#efe9d6] hover:border-glow hover:text-glow flex items-center justify-center"
            >
              {playing ? (
                <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
                  <rect x="2" y="1" width="3.5" height="12" fill="currentColor" />
                  <rect x="8.5" y="1" width="3.5" height="12" fill="currentColor" />
                </svg>
              ) : (
                <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
                  <path d="M3 1l10 6-10 6z" fill="currentColor" />
                </svg>
              )}
            </button>
            <div className="flex-1 grid grid-cols-12 gap-1" role="group" aria-label={t.throughYear}>
              {t.monthsShort.map((label, m) => (
                <button
                  key={m}
                  onClick={() => {
                    setPlaying(false);
                    setPos(m + 0.5);
                  }}
                  aria-pressed={m === month}
                  title={counts ? t.recordsIn(counts[m].toLocaleString(LOCALE[lang]), t.months[m]) : t.months[m]}
                  className="group flex flex-col items-stretch justify-end h-[72px]"
                >
                  <span className="flex-1 flex items-end">
                    <span className={`block w-full transition-colors ${m === month ? "bg-glow" : "bg-[#e8e2cf40] group-hover:bg-[#e8e2cf80]"}`} style={{ height: `${counts ? Math.max(3, (counts[m] / maxCount) * 100) : 3}%` }} />
                  </span>
                  <span className={`label !text-[0.56rem] mt-1.5 ${m === month ? "text-glow" : "text-[#a9a28a]"}`}>{label}</span>
                </button>
              ))}
            </div>
          </div>
          <p className="mt-3 text-xs text-[#a9a28a] max-w-[680px] mx-auto leading-relaxed">
            {total === 0 || (key && loaded === 12 && months.every((m) => !m || !m.length)) ? t.noRecords : t.recordsNote}
            {counts && total ? ` ${t.recordsIn(counts[month].toLocaleString(LOCALE[lang]), t.months[month])}.` : ""}
          </p>
        </div>

        <div className="min-w-0">
          {bands && (
            <div>
              <p className="label text-glow/80">{t.byLatitude}</p>
              <p className="text-xs text-[#a9a28a] mt-1">{t.latNote}</p>
              <svg viewBox="0 -6 264 206" className="w-full mt-3" role="img" aria-label={t.byLatitude}>
                {[90, 60, 30, 0, -30, -60, -90].map((la) => {
                  const y = ((90 - la) / 180) * 180;
                  return (
                    <g key={la}>
                      <line x1="24" x2="264" y1={y} y2={y} stroke={la === 0 ? "#e8e2cf55" : "#e8e2cf1c"} strokeWidth="0.5" />
                      <text x="20" y={y + 2.5} textAnchor="end" fontSize="6.5" fill="#a9a28a" fontFamily="var(--font-plex-mono), monospace">
                        {la === 0 ? "0°" : `${Math.abs(la)}°${la > 0 ? "N" : "S"}`}
                      </text>
                    </g>
                  );
                })}
                {bands.map((col, m) =>
                  col.map((v, b) => (v > 0.004 ? <rect key={`${m}-${b}`} x={24 + m * 20 + 1} y={b * 5} width="18" height="5" fill="#e7c46b" opacity={Math.min(1, 0.1 + Math.sqrt(v) * 0.9)} /> : null))
                )}
                <rect x={24 + month * 20} y="0" width="20" height="180" fill="none" stroke="#e7c46b" strokeWidth="0.8" />
                {t.monthsShort.map((label, m) => (
                  <text key={m} x={24 + m * 20 + 10} y="192" textAnchor="middle" fontSize="6.5" fill={m === month ? "#e7c46b" : "#a9a28a"} fontFamily="var(--font-plex-mono), monospace">
                    {label[0].toUpperCase()}
                  </text>
                ))}
              </svg>
            </div>
          )}
          {file && (
            <div className={bands ? "mt-10" : ""}>
              <p className="label text-glow/80">{t.journeys}</p>
              <table className="w-full mt-3 text-sm">
                <thead>
                  <tr className="label !text-[0.55rem] text-[#a9a28a] text-left">
                    <th className="font-normal pb-2">{t.cols.animal}</th>
                    <th className="font-normal pb-2">{t.cols.from}</th>
                    <th className="font-normal pb-2">{t.cols.to}</th>
                    <th className="font-normal pb-2 text-right">{t.cols.span}</th>
                  </tr>
                </thead>
                <tbody>
                  {file.tracks.map((tr, i) => (
                    <tr key={tr.id + i} className="border-t border-[#e8e2cf1c]">
                      <td className="py-1.5 pr-2">
                        <span className="inline-block w-2.5 h-2.5 mr-2 align-baseline" style={{ background: TRACK_COLORS[i % TRACK_COLORS.length] }} />
                        <span className="text-[#efe9d6] break-all">{tr.id}</span>
                        <span className="block label !text-[0.52rem] text-[#a9a28a] pl-[1.15rem]">{t.tags[tr.tag] ?? t.tags.other}</span>
                      </td>
                      <td className="py-1.5 pr-2 font-mono text-[0.7rem] text-[#c9c2a8] whitespace-nowrap">{tr.pts[0][2]}</td>
                      <td className="py-1.5 pr-2 font-mono text-[0.7rem] text-[#c9c2a8] whitespace-nowrap">{tr.pts[tr.pts.length - 1][2]}</td>
                      <td className="py-1.5 font-mono text-[0.7rem] text-[#c9c2a8] text-right whitespace-nowrap">{t.farthest((Math.round(span(tr.pts) / 10) * 10).toLocaleString(LOCALE[lang]))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {file.tracks.some((tr) => tr.tag === "geolocator") && <p className="mt-4 text-xs text-[#8f8973] leading-relaxed">{t.geolocatorNote}</p>}
            </div>
          )}
        </div>
      </div>

      {file && (
        <div className="mt-12 pt-6 border-t border-[#e8e2cf22]">
          <p className="label text-glow/80">{t.trackData}</p>
          <ul className="mt-3 space-y-3 text-sm text-[#c9c2a8] max-w-[90ch]">
            {file.sources.map((s) => (
              <li key={s.url + s.title}>
                {s.citation || s.title}{" "}
                <a href={s.url} target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-glow break-all">
                  {s.url.replace(/^https?:\/\//, "")}
                </a>{" "}
                <span className="label !text-[0.55rem] text-[#a9a28a] ml-1">{s.licence}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
