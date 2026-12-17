"use client";

// The room's opening globe: every tracked animal the library holds, placed where it was on each day of the year.
// Data: public/migrations/overview.json, drawn from the per-species track files by scripts/migrations/build-overview.mjs.
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import MotionGlobe, { type MotionTrack } from "./MotionGlobe";
import { useLang, useT } from "@/i18n/LangProvider";
import { lp } from "@/i18n/config";

interface Overview {
  step: number; // days between slots
  species: { slug: string; sci: string; en: string | null; es?: string | null; group: string }[];
  /** [index into species, [[slot, lon, lat], ...]] */
  tracks: [number, [number, number, number][]][];
}

export const GROUP_COLORS: Record<string, string> = {
  birds: "#e7c46b",
  mammals: "#f2a87e",
  fishes: "#7fc4ee",
  reptiles: "#9be08f",
  amphibians: "#8fe0c8",
  insects: "#d7a4e8",
  other: "#d8d1bb",
};

export default function YearInMotion() {
  const lang = useLang();
  const t = useT().migrations;
  const router = useRouter();
  const [data, setData] = useState<Overview | null>(null);
  const [pos, setPos] = useState(() => {
    const now = new Date();
    return now.getMonth() + now.getDate() / 31;
  });
  const [playing, setPlaying] = useState(false);
  const [off, setOff] = useState<Set<string>>(new Set());

  useEffect(() => {
    fetch("/migrations/overview.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!j) return;
        setData(j);
        if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(true);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(100, now - last);
      last = now;
      setPos((p) => (p + (dt / 1000) * 0.4) % 12); // a year in thirty seconds
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  const shown = useMemo(() => (data ? data.tracks.filter(([si]) => !off.has(data.species[si].group)) : []), [data, off]);
  const tracks: MotionTrack[] = useMemo(
    () =>
      shown.map(([si, pts]) => {
        const sp = data!.species[si];
        return { color: GROUP_COLORS[sp.group] ?? GROUP_COLORS.other, label: (lang === "es" ? sp.es ?? sp.en : sp.en) ?? sp.sci, pts: pts.map((p) => [p[1], p[2], p[0] * data!.step] as [number, number, number]) };
      }),
    [shown, data, lang]
  );
  const groups = useMemo(() => (data ? [...new Set(data.species.map((s) => s.group))] : []), [data]);
  const month = Math.floor(pos) % 12;
  const day = Math.min(28, Math.floor((pos - Math.floor(pos)) * 30) + 1);

  return (
    <div>
      <div className="relative max-w-[760px] mx-auto">
        <MotionGlobe tracks={tracks} t={pos} showLines={false} trailDays={25} maxGap={16} initial={[10, 25]} onPickTrack={(i) => router.push(lp(lang, `/migrations/${data!.species[shown[i][0]].slug}`))} />
        <p className="absolute left-3 top-3 font-display text-2xl sm:text-3xl text-[#efe9d6] tabular-nums pointer-events-none">
          {lang === "es" ? `${day} de ${t.months[month]}` : `${day} ${t.months[month]}`}
        </p>
      </div>
      <div className="mt-5 flex items-center gap-3 max-w-[760px] mx-auto">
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
              className={`h-11 label !text-[0.58rem] border-t-2 ${m === month ? "border-glow text-glow" : "border-[#e8e2cf33] text-[#a9a28a] hover:text-[#efe9d6]"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {groups.length > 1 && (
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {groups.map((g) => {
            const on = !off.has(g);
            return (
              <button
                key={g}
                aria-pressed={on}
                onClick={() =>
                  setOff((prev) => {
                    const next = new Set(prev);
                    if (next.has(g)) next.delete(g);
                    else next.add(g);
                    return next;
                  })
                }
                className={`flex items-center gap-2 border px-3 py-1.5 text-sm ${on ? "border-[#e8e2cf55] text-[#efe9d6]" : "border-[#e8e2cf22] text-[#8f8973]"}`}
              >
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: on ? GROUP_COLORS[g] ?? GROUP_COLORS.other : "transparent", outline: `1px solid ${GROUP_COLORS[g] ?? GROUP_COLORS.other}` }} />
                {t.groups[g] ?? g}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
