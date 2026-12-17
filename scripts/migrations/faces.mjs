// A photograph for each tracked species, with its credit, from iNaturalist (openly licensed photos only).
// Writes data/migrations/faces.json: { slug: { img, attribution, inat } }. Keeps what it already has.
// Run: node scripts/migrations/faces.mjs   (one request a second, as iNaturalist asks)
import fs from "node:fs";
const OUT = "data/migrations/faces.json";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const index = JSON.parse(fs.readFileSync("data/migrations/tracks-index.json", "utf8"));
const faces = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : {};
// a study's older or misspelt name: the register's name for the same species is tried as well
let links = {};
let register = { species: [] };
try {
  links = JSON.parse(fs.readFileSync("data/migrations/track-links.json", "utf8"));
  register = JSON.parse(fs.readFileSync("data/migrations/register.json", "utf8"));
} catch {}
const listed = new Map(register.species.map((m) => [m.slug, m.sci]));
const UA = { "User-Agent": "TheNatureLibrary/1.0 (+https://thenaturelibrary.org)" };
let added = 0;
for (const sp of index.species) {
  if (faces[sp.slug]) continue;
  try {
    let t = null;
    for (const name of [...new Set([sp.sci, listed.get(links[sp.slug] ?? "")].filter(Boolean))]) {
      const r = await fetch(`https://api.inaturalist.org/v1/taxa?q=${encodeURIComponent(name)}&rank=species&per_page=5&is_active=true`, { headers: UA });
      if (r.status === 429) {
        await sleep(30000);
        continue;
      }
      const j = await r.json();
      // the species under this name, or the one iNaturalist files this name under as a synonym
      t = (j.results ?? []).find((x) => x.name.toLowerCase() === name.toLowerCase()) ?? (j.results ?? []).find((x) => (x.matched_term ?? "").toLowerCase() === name.toLowerCase()) ?? null;
      if (t) break;
      await sleep(1100);
    }
    let p = t?.default_photo;
    if (t && !p?.license_code) {
      // the photo iNaturalist shows first is all-rights-reserved: take the first openly licensed one further down
      await sleep(1100);
      const full = await (await fetch(`https://api.inaturalist.org/v1/taxa/${t.id}`, { headers: UA })).json();
      p = (full.results?.[0]?.taxon_photos ?? []).map((x) => x.photo).find((x) => x.license_code && x.medium_url);
    }
    if (p?.license_code && p.medium_url) {
      faces[sp.slug] = { img: p.medium_url.replace("/medium.", "/large."), attribution: p.attribution, inat: t.id };
      added++;
    } else console.log("no open photo:", sp.sci);
  } catch (e) {
    console.log("failed:", sp.sci, e.message);
  }
  await sleep(1100);
}
fs.writeFileSync(OUT, JSON.stringify(faces, null, 1));
console.log(`${added} added, ${Object.keys(faces).length} faces in all`);
