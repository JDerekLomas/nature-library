// The Migrations room's opening globe: every tracked species at once, each animal reduced to where it was
// every fifth day of one year. Reads public/migrations/tracks/*.json (built by scripts/tracks) and writes
// public/migrations/overview.json. No positions are invented: a slot with no fix within four days stays empty.
// Run: node scripts/migrations/build-overview.mjs
import fs from "node:fs";
import path from "node:path";

const DIR = "public/migrations/tracks";
const STEP = 5; // days
const SLOTS = 73;
const PER_SPECIES = 3;
const DAY = 86400000;
const RAD = Math.PI / 180;
const km = (a, b) => {
  const s = Math.sin(((b[1] - a[1]) * RAD) / 2) ** 2 + Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin(((b[0] - a[0]) * RAD) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(s));
};

const index = JSON.parse(fs.readFileSync("data/migrations/tracks-index.json", "utf8"));
let register = { species: [] };
try {
  register = JSON.parse(fs.readFileSync("data/migrations/register.json", "utf8"));
} catch {}
const listed = new Map(register.species.map((m) => [m.slug, m]));
const namesEs = JSON.parse(fs.readFileSync("data/migrations/track-names-es.json", "utf8"));
let links = {};
try {
  links = JSON.parse(fs.readFileSync("data/migrations/track-links.json", "utf8"));
} catch {}
// the same rule as src/lib/migrations.ts: a tracked species is shown if the register lists it as migratory,
// or if its tagged animals were at some point at least 500 km apart
const FAR_KM = 500;

const species = [];
const tracks = [];
for (const info of index.species) {
  const f = path.join(DIR, `${info.slug}.json`);
  if (!fs.existsSync(f)) continue;
  const page = listed.has(info.slug) ? info.slug : links[info.slug] ?? info.slug;
  const m = listed.get(page);
  if (!m && info.maxKm < FAR_KM) continue;
  const file = JSON.parse(fs.readFileSync(f, "utf8"));
  // the animals that went farthest tell the journey best
  const ranked = file.tracks
    .map((tr) => {
      const p = tr.pts;
      const step = Math.max(1, Math.floor(p.length / 60));
      let far = 0;
      for (let i = 0; i < p.length; i += step) for (let j = i + step; j < p.length; j += step) far = Math.max(far, km(p[i], p[j]));
      return { tr, far };
    })
    .filter((x) => x.far >= 100)
    .sort((a, b) => b.far - a.far)
    .slice(0, PER_SPECIES);
  if (!ranked.length) continue;
  const si = species.length;
  species.push({ slug: page, sci: m?.sci ?? info.sci, en: m?.en ?? info.en?.split(",")[0].trim() ?? null, es: m?.es ?? namesEs[info.slug] ?? null, group: info.group });
  for (const { tr } of ranked) {
    const pts = tr.pts.map((p) => ({ lon: p[0], lat: p[1], t: Date.parse(p[2]) / DAY }));
    // the 365 days of this animal's record that fill the most slots
    let best = null;
    for (let s = 0; s < pts.length; s += Math.max(1, Math.floor(pts.length / 40))) {
      const start = pts[s].t;
      const filled = new Set();
      for (const p of pts) if (p.t >= start && p.t < start + 365) filled.add(Math.floor((p.t - start) / STEP));
      if (!best || filled.size > best.n) best = { start, n: filled.size };
    }
    const win = pts.filter((p) => p.t >= best.start && p.t < best.start + 365);
    const out = [];
    for (let slot = 0; slot < SLOTS; slot++) {
      // slot 0 is 1 January: place each fix by its own day of the year
      const want = slot * STEP;
      let pick = null;
      let gap = 4.01;
      for (const p of win) {
        const d = new Date(p.t * DAY);
        const doy = (Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 1)) / DAY;
        const g = Math.min(Math.abs(doy - want), 365 - Math.abs(doy - want));
        if (g < gap) {
          gap = g;
          pick = p;
        }
      }
      if (pick) out.push([slot, +pick.lon.toFixed(2), +pick.lat.toFixed(2)]);
    }
    if (out.length >= 6) tracks.push([si, out]);
  }
}
fs.writeFileSync("public/migrations/overview.json", JSON.stringify({ built: new Date().toISOString().slice(0, 10), step: STEP, species, tracks }));
console.log(`${species.length} species, ${tracks.length} animals, ${(fs.statSync("public/migrations/overview.json").size / 1024).toFixed(0)} KB`);
