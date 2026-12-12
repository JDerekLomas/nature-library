// Pass 1a: every scientific name, family and Red List category against the reference databases.
//   node scripts/audit/names.mjs            (resumable; results in data/factcheck/audit/names.json)
// Compares each codex sheet and remedy with
//   - the GBIF Backbone Taxonomy (does the name exist, is it accepted, which family and kingdom),
//   - iNaturalist (the name the site's own pages are built on),
//   - the IUCN Red List checklist as published on GBIF (the current category).
// It only reports. A flag is a reason to look, not a correction: backbones disagree with each other.
import { P, AUDIT, readJSON, writeJSON, getJSON, pool, loadRecords, sleep } from "./lib.mjs";

const OUT = `${AUDIT}/names.json`;
const IUCN_DATASET = "19491596-35ae-4a91-9a98-85cf505f1bd3";
const CODE = {
  LEAST_CONCERN: "LC", NEAR_THREATENED: "NT", VULNERABLE: "VU", ENDANGERED: "EN", CRITICALLY_ENDANGERED: "CR",
  EXTINCT_IN_THE_WILD: "EW", EXTINCT: "EX", DATA_DEFICIENT: "DD", NOT_EVALUATED: "NE", CONSERVATION_DEPENDENT: "NT",
};
const done = readJSON(OUT, {});
const records = loadRecords().filter((r) => r.kind === "codex" || r.kind === "remedy");
const canon = (s) => String(s || "").replace(/\s+/g, " ").replace(/ × /g, " ×").trim().toLowerCase();

async function gbif(name, kingdom) {
  const k = kingdom && !/Protist/i.test(kingdom) ? `&kingdom=${kingdom}` : "";
  const j = await getJSON(`https://api.gbif.org/v1/species/match?verbose=true&name=${encodeURIComponent(name)}${k}`);
  if (!j) return { reached: j !== undefined, matchType: "NONE" };
  return {
    reached: true, matchType: j.matchType, status: j.status, rank: j.rank, key: j.usageKey, matched: j.canonicalName,
    accepted: j.status === "SYNONYM" ? j.species : undefined, family: j.family, order: j.order, kingdom: j.kingdom,
    alternatives: (j.alternatives || []).slice(0, 3).map((a) => `${a.canonicalName} (${a.status}, ${a.family})`),
  };
}

async function iucn(name) {
  const j = await getJSON(`https://api.gbif.org/v1/species/search?datasetKey=${IUCN_DATASET}&q=${encodeURIComponent(name)}&limit=20`);
  if (!j) return { reached: j !== undefined };
  const exact = j.results.filter((x) => canon(x.canonicalName) === canon(name) && /SPECIES|SUBSPECIES|VARIETY/.test(x.rank || ""));
  const acc = exact.find((x) => x.taxonomicStatus === "ACCEPTED") || exact[0];
  if (!acc) return { reached: true, found: false };
  let hit = acc;
  if (acc.taxonomicStatus !== "ACCEPTED" && acc.acceptedKey) hit = (await getJSON(`https://api.gbif.org/v1/species/${acc.acceptedKey}`)) || acc;
  let status = hit.threatStatuses?.[0];
  if (!status && hit.key) {
    const d = await getJSON(`https://api.gbif.org/v1/species/${hit.key}/distributions`);
    status = d?.results?.find((x) => x.threatStatus)?.threatStatus;
  }
  return { reached: true, found: true, assessedAs: hit.canonicalName || hit.scientificName, viaSynonym: hit !== acc, category: CODE[status] || status || null };
}

async function inat(name) {
  const j = await getJSON(`https://api.inaturalist.org/v1/taxa?q=${encodeURIComponent(name)}&per_page=30&is_active=any`);
  if (!j) return { reached: j !== undefined };
  const lc = canon(name);
  const exact = j.results.filter((t) => canon(t.name) === lc);
  const active = exact.find((t) => t.is_active) || j.results.find((t) => t.is_active && canon(t.matched_term) === lc);
  const t = active || exact[0];
  if (!t) return { reached: true, found: false };
  return {
    reached: true, found: true, id: t.id, name: t.name, rank: t.rank, active: t.is_active,
    currentName: canon(t.name) === lc ? undefined : t.name, // set when iNaturalist files our name under another
    iucn: t.conservation_status?.authority?.includes("IUCN") ? (t.conservation_status.status || "").toUpperCase() : undefined,
  };
}

function flags(r, g, u, n) {
  const e = r.entry;
  const f = [];
  if (g.reached && g.matchType === "NONE") f.push({ level: "high", what: "name", note: `GBIF has no match for "${e.scientific}"${g.alternatives?.length ? `; nearest: ${g.alternatives.join("; ")}` : ""}` });
  else if (g.matchType === "FUZZY") f.push({ level: "high", what: "name", note: `GBIF only matches by approximation: "${g.matched}" — possible misspelling` });
  else if (g.matchType === "HIGHERRANK") f.push({ level: "high", what: "name", note: `GBIF matches only the ${String(g.rank).toLowerCase()} ${g.matched}, not the species` });
  if (g.status === "SYNONYM") f.push({ level: "medium", what: "name", note: `GBIF treats it as a synonym of ${g.accepted}` });
  if (g.status === "DOUBTFUL") f.push({ level: "medium", what: "name", note: "GBIF marks the name doubtful" });
  // many medicinal plants have simply never been recorded on iNaturalist; that is only worth a look when GBIF is unsure too
  const gbifSure = g.matchType === "EXACT" && g.status === "ACCEPTED";
  if (n.reached && n.found === false && !(r.kind === "remedy" && gbifSure) && !/ x /.test(e.scientific)) f.push({ level: gbifSure ? "low" : "medium", what: "name", note: "iNaturalist has no taxon under this name" });
  if (/ x /.test(e.scientific)) f.push({ level: "low", what: "name", note: 'hybrid written with a plain "x"; the codex and iNaturalist write "×"' });
  if (n.currentName) f.push({ level: "medium", what: "name", note: `iNaturalist files it under ${n.currentName}` });
  if (n.found && n.active === false) f.push({ level: "medium", what: "name", note: "iNaturalist's taxon of this name is inactive (superseded)" });
  if (g.family && e.family && g.matchType === "EXACT" && canon(g.family) !== canon(e.family)) f.push({ level: "low", what: "family", note: `entry says ${e.family}; GBIF says ${g.family}` });
  if (g.kingdom && e.kingdom && g.matchType === "EXACT" && canon(g.kingdom) !== canon(e.kingdom) && !/protist|protozoa|chromista/i.test(e.kingdom + g.kingdom)) f.push({ level: "high", what: "kingdom", note: `entry says ${e.kingdom}; GBIF says ${g.kingdom}` });
  if (r.kind === "codex" && e.animal?.order && g.order && g.matchType === "EXACT" && canon(g.order) !== canon(e.animal.order)) f.push({ level: "low", what: "order", note: `entry says ${e.animal.order}; GBIF says ${g.order}` });
  if (r.kind === "codex" && u.reached) {
    const have = e.iucn || "NE";
    if (u.found && u.category && u.category !== have) f.push({ level: "high", what: "iucn", note: `entry says ${have}; the Red List checklist says ${u.category}${u.viaSynonym ? ` (assessed as ${u.assessedAs})` : ""}` });
    if (!u.found && !["NE", "DD"].includes(have)) f.push({ level: "medium", what: "iucn", note: `entry says ${have}, but the Red List checklist has no assessment under this name${n.iucn ? ` (iNaturalist shows ${n.iucn})` : ""}` });
  }
  return f;
}

let n = 0;
const todo = records.filter((r) => !done[r.id] || done[r.id].scientific !== r.entry.scientific || !done[r.id].gbif.reached || !done[r.id].inat.reached || (r.kind === "codex" && !done[r.id].iucn.reached));
console.log(`${records.length} names, ${todo.length} to check`);
await pool(todo, 3, async (r) => {
  const name = r.entry.scientific;
  const [g, u] = await Promise.all([gbif(name, r.entry.kingdom), r.kind === "codex" ? iucn(name) : Promise.resolve({ reached: false })]);
  const i = await inat(name);
  done[r.id] = { scientific: name, gbif: g, iucn: u, inat: i, flags: flags(r, g, u, i) };
  if (++n % 50 === 0) {
    writeJSON(OUT, done);
    console.log(`${n}/${todo.length}`);
  }
  await sleep(900); // iNaturalist asks for about one request a second
});
// flags are recomputed for every record from what was fetched, so a change to the rules needs no new requests
for (const r of records) { const d = done[r.id]; if (d) d.flags = flags(r, d.gbif, d.iucn, d.inat); }
// drop results for records that no longer exist
const live = new Set(records.map((r) => r.id));
for (const k of Object.keys(done)) if (!live.has(k)) delete done[k];
writeJSON(OUT, done);
const all = Object.entries(done).flatMap(([id, v]) => v.flags.map((f) => ({ id, ...f })));
const by = (k) => all.reduce((m, f) => ((m[f[k]] = (m[f[k]] || 0) + 1), m), {});
console.log(`done. ${all.length} flags in ${new Set(all.map((f) => f.id)).size} records`, by("what"), by("level"));
