// Photos and iNaturalist ids for remedies without a codex sheet → data/apothecary/photos.json (cached; only fetches what is missing)
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const DIR = path.join(ROOT, "data/apothecary/remedies");
const OUT = path.join(ROOT, "data/apothecary/photos.json");
const cache = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : {};
const codex = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, "data/codex.built.json"), "utf8")).map((e) => e.slug));

const remedies = fs.readdirSync(DIR).filter((f) => f.endsWith(".json")).flatMap((f) => { try { return JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")); } catch { return []; } });
// "×" and "x" spell the same hybrid; retry anything that found no photo last time
const norm = (n) => n.toLowerCase().replace(/\s[×x]\s/g, " ").replace(/\s+/g, " ").trim();
const todo = remedies.filter((r) => !codex.has(r.slug) && (!(r.slug in cache) || !cache[r.slug]?.img || process.env.RETRY));
console.log(`${todo.length} to look up`);
for (const r of todo) {
  const names = [r.scientific, ...(r.synonyms ?? [])];
  let hit = null;
  for (const n of names) {
    const res = await fetch(`https://api.inaturalist.org/v1/taxa?q=${encodeURIComponent(n)}&per_page=5&is_active=true`);
    if (!res.ok) { await new Promise((s) => setTimeout(s, 3000)); continue; }
    const j = await res.json();
    const want = new Set(names.map(norm));
    const ok = (j.results ?? []).filter((x) => want.has(norm(x.name)) || (x.matched_term && want.has(norm(x.matched_term))));
    // iNaturalist keeps some duplicate taxa without photos; prefer the one that has one, then the most observed
    hit = ok.sort((a, b) => Number(!!b.default_photo) - Number(!!a.default_photo) || (b.observations_count ?? 0) - (a.observations_count ?? 0))[0];
    if (hit) break;
    await new Promise((s) => setTimeout(s, 700));
  }
  cache[r.slug] = hit
    ? { inatId: hit.id, img: hit.default_photo?.medium_url ?? null, attribution: hit.default_photo?.attribution ?? null, observations: hit.observations_count }
    : null;
  fs.writeFileSync(OUT, JSON.stringify(cache, null, 0));
  await new Promise((s) => setTimeout(s, 700));
}
console.log(`photos for ${Object.values(cache).filter((x) => x?.img).length} remedies`);
