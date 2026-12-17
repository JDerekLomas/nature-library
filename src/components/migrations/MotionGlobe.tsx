"use client";

// A night globe that shows movement through the year: where a species is recorded month by month
// (points, cross-faded between months) and the journeys of tagged animals (lines, with each animal's
// position on the day of the year being shown). Nothing here is drawn by hand: points are GBIF records,
// lines are fixes from tracking studies.
import { useEffect, useRef, useState } from "react";
import { geoOrthographic, geoPath, geoGraticule10, geoInterpolate } from "d3-geo";
import { feature } from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";
import land110 from "world-atlas/land-110m.json";

const LAND = feature(land110 as unknown as Topology, (land110 as unknown as Topology).objects.land as GeometryCollection);
const GRATICULE = geoGraticule10();
const RAD = Math.PI / 180;
const YEAR = 365.25;

export interface MotionTrack {
  /** fixes in time order: [lon, lat, day], day counted from any fixed origin */
  pts: [number, number, number][];
  color: string;
  label?: string;
  href?: string;
}

interface Props {
  /** twelve layers of records (lon, lat, weight triples), January first; a missing month is null */
  months?: (Float32Array | null)[];
  tracks?: MotionTrack[];
  /** position in the year: 0 = 1 January, 12 = 31 December */
  t: number;
  /** [lon, lat] to turn to when it changes */
  focus?: [number, number] | null;
  initial?: [number, number];
  /** how many days of trail to draw behind each animal */
  trailDays?: number;
  /** draw each journey's whole line faintly beneath the moving animals */
  showLines?: boolean;
  pointColor?: [number, number, number];
  /** two fixes further apart in time than this many days are not joined: the animal is simply not shown between them */
  maxGap?: number;
  onPickTrack?: (i: number) => void;
  className?: string;
}

/** Where a track is on a day of the year, if it has fixes around that day in any year it covers. */
function positionAt(tr: MotionTrack, doy: number, maxGap = 45): [number, number] | null {
  const p = tr.pts;
  if (p.length < 2) return null;
  const first = p[0][2];
  const last = p[p.length - 1][2];
  // the first year of the track that holds this day of the year
  let d = doy + YEAR * Math.ceil((first - doy) / YEAR);
  for (; d <= last; d += YEAR) {
    let lo = 0;
    let hi = p.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (p[mid][2] <= d) lo = mid;
      else hi = mid;
    }
    const a = p[lo];
    const b = p[hi];
    if (b[2] - a[2] > maxGap) continue;
    const f = b[2] === a[2] ? 0 : (d - a[2]) / (b[2] - a[2]);
    return geoInterpolate([a[0], a[1]], [b[0], b[1]])(Math.max(0, Math.min(1, f))) as [number, number];
  }
  return null;
}

export default function MotionGlobe({ months, tracks, t, focus, initial = [0, 20], trailDays = 24, showLines = true, pointColor = [231, 196, 107], maxGap = 30, onPickTrack, className = "" }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef({ months, tracks, t, trailDays, showLines, pointColor, maxGap });
  live.current = { months, tracks, t, trailDays, showLines, pointColor, maxGap };
  const state = useRef({
    rot: [-initial[0], -initial[1]] as [number, number],
    drag: null as null | { x: number; y: number; rot: [number, number]; moved: number },
    target: null as null | [number, number],
    size: 400,
    heads: [] as { x: number; y: number; i: number }[],
  });
  const [hover, setHover] = useState<{ x: number; y: number; label: string } | null>(null);

  useEffect(() => {
    if (focus) state.current.target = [-focus[0], -Math.max(-55, Math.min(55, focus[1]))];
  }, [focus]);

  useEffect(() => {
    const cv = canvas.current!;
    const ctx = cv.getContext("2d")!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const ro = new ResizeObserver(() => {
      const w = wrap.current!.clientWidth;
      state.current.size = w;
      cv.width = w * dpr;
      cv.height = w * dpr;
      cv.style.width = `${w}px`;
      cv.style.height = `${w}px`;
    });
    ro.observe(wrap.current!);

    let raf = 0;
    let visible = true;
    const io = new IntersectionObserver(([en]) => {
      const was = visible;
      visible = en.isIntersecting;
      if (visible && !was && !raf) raf = requestAnimationFrame(draw);
    });
    io.observe(wrap.current!);

    const draw = () => {
      if (!visible || document.hidden) {
        raf = 0;
        return;
      }
      const s = state.current;
      const L = live.current;
      const W = s.size * dpr;
      const r = (W / 2) * 0.96;
      const cx = W / 2;
      const cy = W / 2;
      if (s.target && !s.drag) {
        const dl = ((s.target[0] - s.rot[0] + 540) % 360) - 180;
        const dp = s.target[1] - s.rot[1];
        s.rot[0] += dl * 0.07;
        s.rot[1] += dp * 0.07;
        if (Math.abs(dl) < 0.05 && Math.abs(dp) < 0.05) s.target = null;
      }
      const proj = geoOrthographic().scale(r).translate([cx, cy]).rotate([s.rot[0], s.rot[1], 0]).clipAngle(90);
      const path = geoPath(proj, ctx);
      ctx.clearRect(0, 0, W, W);

      const g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
      g.addColorStop(0, "#1b2a2a");
      g.addColorStop(1, "#080d0c");
      ctx.beginPath();
      path({ type: "Sphere" });
      ctx.fillStyle = g;
      ctx.fill();
      ctx.beginPath();
      path(GRATICULE);
      ctx.strokeStyle = "#e8e2cf12";
      ctx.lineWidth = 0.6 * dpr;
      ctx.stroke();
      ctx.beginPath();
      path(LAND);
      ctx.fillStyle = "#1a261e";
      ctx.fill();
      ctx.strokeStyle = "#c9c2a84a";
      ctx.lineWidth = 0.8 * dpr;
      ctx.stroke();

      // the visible hemisphere's centre, for culling
      const lam = -s.rot[0] * RAD;
      const phi = -s.rot[1] * RAD;
      const vx = Math.cos(phi) * Math.cos(lam);
      const vy = Math.cos(phi) * Math.sin(lam);
      const vz = Math.sin(phi);
      const facing = (lon: number, lat: number) => {
        const cl = Math.cos(lat * RAD);
        return cl * Math.cos(lon * RAD) * vx + cl * Math.sin(lon * RAD) * vy + Math.sin(lat * RAD) * vz;
      };

      // records: this month fading into the next
      const tt = ((L.t % 12) + 12) % 12;
      if (L.months) {
        const m0 = Math.floor(tt) % 12;
        const f = tt - Math.floor(tt);
        const [cr, cg, cb] = L.pointColor;
        ctx.globalCompositeOperation = "lighter";
        const dot = Math.max(2.2, r / 150) * dpr;
        for (const [m, alpha] of [
          [m0, 1 - f],
          [(m0 + 1) % 12, f],
        ] as [number, number][]) {
          const pts = L.months[m];
          if (!pts || alpha < 0.02) continue;
          for (let i = 0; i < pts.length; i += 3) {
            if (facing(pts[i], pts[i + 1]) <= 0.03) continue;
            const p = proj([pts[i], pts[i + 1]]);
            if (!p) continue;
            const v = pts[i + 2];
            const size = dot * (0.8 + v * 0.9);
            ctx.fillStyle = `rgba(${cr},${cg},${cb},${(0.34 + v * 0.6) * alpha})`;
            ctx.beginPath();
            ctx.arc(p[0], p[1], size / 2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.globalCompositeOperation = "source-over";
      }

      // journeys
      s.heads = [];
      if (L.tracks?.length) {
        const doy = (tt / 12) * YEAR;
        if (L.showLines) {
          ctx.lineWidth = 0.9 * dpr;
          for (const tr of L.tracks) {
            ctx.beginPath();
            path({ type: "LineString", coordinates: tr.pts.map((p) => [p[0], p[1]]) });
            ctx.strokeStyle = tr.color + "40";
            ctx.stroke();
          }
        }
        ctx.lineCap = "round";
        L.tracks.forEach((tr, i) => {
          const head = positionAt(tr, doy, L.maxGap);
          if (!head) return;
          // the last days of travel as a fading tail
          const steps = 8;
          let prev: [number, number] | null = null;
          for (let k = steps; k >= 0; k--) {
            const q = k === 0 ? head : positionAt(tr, (((doy - (L.trailDays * k) / steps) % YEAR) + YEAR) % YEAR, L.maxGap);
            if (q && prev) {
              ctx.beginPath();
              path({ type: "LineString", coordinates: [prev, q] });
              ctx.strokeStyle = tr.color;
              ctx.globalAlpha = 0.15 + 0.75 * (1 - k / steps);
              ctx.lineWidth = (1 + 1.6 * (1 - k / steps)) * dpr;
              ctx.stroke();
            }
            prev = q;
          }
          ctx.globalAlpha = 1;
          if (facing(head[0], head[1]) <= 0.02) return;
          const p = proj(head);
          if (!p) return;
          ctx.beginPath();
          ctx.arc(p[0], p[1], 5.5 * dpr, 0, Math.PI * 2);
          ctx.fillStyle = tr.color + "44";
          ctx.fill();
          ctx.beginPath();
          ctx.arc(p[0], p[1], 2.6 * dpr, 0, Math.PI * 2);
          ctx.fillStyle = "#fffdf2";
          ctx.fill();
          s.heads.push({ x: p[0] / dpr, y: p[1] / dpr, i });
        });
      }

      const shade = ctx.createRadialGradient(cx, cy, r * 0.75, cx, cy, r);
      shade.addColorStop(0, "rgba(0,0,0,0)");
      shade.addColorStop(1, "rgba(0,0,0,0.5)");
      ctx.beginPath();
      path({ type: "Sphere" });
      ctx.fillStyle = shade;
      ctx.fill();
      ctx.strokeStyle = "#e8e2cf44";
      ctx.lineWidth = 1.1 * dpr;
      ctx.stroke();
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    const wake = () => !document.hidden && visible && !raf && (raf = requestAnimationFrame(draw));
    document.addEventListener("visibilitychange", wake);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", wake);
    };
  }, []);

  const nearest = (e: React.PointerEvent, within = 16) => {
    const rect = canvas.current!.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    let best: { x: number; y: number; i: number } | null = null;
    let bd = within;
    for (const h of state.current.heads) {
      const d = Math.hypot(h.x - x, h.y - y);
      if (d < bd) {
        bd = d;
        best = h;
      }
    }
    return best;
  };

  return (
    <div ref={wrap} className={`relative select-none ${className}`}>
      <canvas
        ref={canvas}
        className={`block touch-none ${hover && onPickTrack ? "cursor-pointer" : "cursor-grab active:cursor-grabbing"}`}
        onPointerDown={(e) => {
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
          const s = state.current;
          s.drag = { x: e.clientX, y: e.clientY, rot: [...s.rot] as [number, number], moved: 0 };
          s.target = null;
        }}
        onPointerMove={(e) => {
          const s = state.current;
          if (!s.drag) {
            const h = nearest(e);
            const label = h ? live.current.tracks?.[h.i]?.label : undefined;
            setHover(h && label ? { x: h.x, y: h.y, label } : null);
            return;
          }
          const k = 180 / s.size / 1.1;
          const dx = e.clientX - s.drag.x;
          const dy = e.clientY - s.drag.y;
          s.drag.moved = Math.max(s.drag.moved, Math.hypot(dx, dy));
          s.rot = [s.drag.rot[0] + dx * k, Math.max(-80, Math.min(80, s.drag.rot[1] - dy * k))];
        }}
        onPointerUp={(e) => {
          const s = state.current;
          const moved = s.drag?.moved ?? 0;
          s.drag = null;
          if (moved < 4 && onPickTrack) {
            const h = nearest(e, 22);
            if (h) onPickTrack(h.i);
          }
        }}
        onPointerLeave={() => setHover(null)}
      />
      {hover && (
        <span className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap bg-[#0d1310ee] border border-[#e8e2cf33] px-2 py-1 text-xs text-[#efe9d6]" style={{ left: hover.x, top: hover.y - 10 }}>
          {hover.label}
        </span>
      )}
    </div>
  );
}

// ——— reading GBIF's monthly maps ———
const monthCache = new Map<string, Float32Array>();
const TILES: [number, number][] = [0, 1, 2, 3].flatMap((x) => [0, 1].map((y) => [x, y] as [number, number]));

/**
 * Records of a taxon in one month of the year (all years together), as points: lon, lat, weight.
 * GBIF's ad-hoc map draws one small dot per grid cell that holds records, coloured by how many
 * (yellow for a few, through orange, to red for very many). Each dot is found on the tile and becomes one
 * point at its own centre; the weight runs from 0 (few records) to 1 (the most).
 */
export async function loadMonth(taxonKey: number, month: number, signal?: AbortSignal): Promise<Float32Array> {
  const key = `${taxonKey}|${month}`;
  const hit = monthCache.get(key);
  if (hit) return hit;
  const out: number[] = [];
  await Promise.all(
    TILES.map(async ([tx, ty]) => {
      // zoom 1 in plate carrée: four tiles across, two down, each 90° square
      const url = `https://api.gbif.org/v2/map/occurrence/adhoc/1/${tx}/${ty}@1x.png?srs=EPSG:4326&style=classic.point&taxonKey=${taxonKey}&month=${month}`;
      const res = await fetch(url, { signal });
      if (res.status === 204) return; // no records this month in this part of the world
      if (!res.ok) throw new Error(`GBIF ${res.status}`);
      const bmp = await createImageBitmap(await res.blob());
      const c = document.createElement("canvas");
      c.width = bmp.width;
      c.height = bmp.height;
      const ctx = c.getContext("2d", { willReadFrequently: true })!;
      ctx.drawImage(bmp, 0, 0);
      const { data, width, height } = ctx.getImageData(0, 0, c.width, c.height);
      // each dot is a small island of opaque pixels: walk every island once and keep its centre and strongest colour
      const seen = new Uint8Array(width * height);
      const stack: number[] = [];
      for (let start = 0; start < width * height; start++) {
        if (seen[start] || data[start * 4 + 3] < 40) continue;
        let sx = 0, sy = 0, n = 0, best = 0;
        stack.push(start);
        seen[start] = 1;
        while (stack.length) {
          const i = stack.pop()!;
          const x = i % width;
          const y = (i - x) / width;
          sx += x;
          sy += y;
          n++;
          // less green = more records
          const v = 1 - data[i * 4 + 1] / 255;
          if (v > best) best = v;
          for (const j of [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, y > 0 ? i - width : -1, y < height - 1 ? i + width : -1]) {
            if (j >= 0 && !seen[j] && data[j * 4 + 3] >= 40) {
              seen[j] = 1;
              stack.push(j);
            }
          }
        }
        const lon = -180 + tx * 90 + ((sx / n + 0.5) / width) * 90;
        const lat = 90 - ty * 90 - ((sy / n + 0.5) / height) * 90;
        out.push(lon, lat, Math.min(1, Math.max(0, best)));
      }
    })
  );
  const arr = new Float32Array(out);
  monthCache.set(key, arr);
  return arr;
}
