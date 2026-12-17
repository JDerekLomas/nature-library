// Tracking studies and the register do not always use the same name for a species (Oceanodroma leucorhoa in a
// study, Hydrobates leucorhous in the register). For each tracked species the register does not list under the
// study's name, ask the GBIF backbone which species the name belongs to and look for that species in the register.
// Writes data/migrations/track-links.json: { "<tracked slug>": "<register slug>" }.
//   node scripts/migrations/link-tracks.mjs
import fs from "node:fs";

const UA = { "User-Agent": "TheNatureLibrary/1.0 (+https://thenaturelibrary.org)" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const register = JSON.parse(fs.readFileSync("data/migrations/register.json", "utf8"));
const tracked = JSON.parse(fs.readFileSync("data/migrations/tracks-index.json", "utf8")).species;
const out = "data/migrations/track-links.json";
const links = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, "utf8")) : {};
const bySlug = new Set(register.species.map((s) => s.slug));
const byGbif = new Map(register.species.filter((s) => s.gbif).map((s) => [s.gbif, s.slug]));

for (const t of tracked) {
  if (bySlug.has(t.slug) || t.slug in links) continue;
  let r = null;
  for (let i = 0; i < 4 && !r; i++) r = await fetch(`https://api.gbif.org/v1/species/match?name=${encodeURIComponent(t.sci)}&kingdom=Animalia`, { headers: UA }).catch(() => sleep(3000).then(() => null));
  if (!r) {
    console.log(`GBIF did not answer: ${t.sci}`);
    continue;
  }
  if (!r.ok) {
    console.log(`GBIF ${r.status}: ${t.sci}`);
    continue;
  }
  const m = await r.json();
  // a fuzzy match can be a different animal: take exact matches, and fuzzy ones only when GBIF is nearly certain
  const sure = m.rank === "SPECIES" && (m.matchType === "EXACT" || (m.matchType === "FUZZY" && m.confidence >= 95));
  const key = sure ? m.acceptedUsageKey ?? m.usageKey : null;
  const slug = key ? byGbif.get(key) : undefined;
  links[t.slug] = slug ?? null;
  console.log(`${t.sci} → ${slug ?? "not in the register"}${m.matchType === "FUZZY" ? ` (GBIF reads it as ${m.canonicalName})` : ""}`);
  await sleep(250);
}
// drop links for species no longer tracked, or now listed under the study's own name
for (const k of Object.keys(links)) if (!tracked.some((t) => t.slug === k) || bySlug.has(k)) delete links[k];
fs.writeFileSync(out, JSON.stringify(Object.fromEntries(Object.entries(links).sort()), null, 1) + "\n");
console.log(`${Object.values(links).filter(Boolean).length} linked, ${Object.values(links).filter((v) => !v).length} not in the register`);
