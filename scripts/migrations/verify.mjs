// Checks data/migrations/register.json against its contract and prints the spot-check table.
// Run: node scripts/migrations/verify.mjs      (exits 1 if a hard check fails)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const reg = JSON.parse(fs.readFileSync(path.join(ROOT, "data/migrations/register.json"), "utf8"));
const S = reg.species;
let bad = 0;
const fail = (m) => { bad++; console.log("FAIL " + m); };
const tally = (f) => S.reduce((m, e) => { for (const k of [].concat(f(e))) m[k] = (m[k] || 0) + 1; return m; }, {});

console.log(`built ${reg.built}: ${S.length} species`);
console.log("by group :", tally((e) => e.group));
console.log("by source:", tally((e) => e.src));
console.log("sources block:", Object.fromEntries(Object.entries(reg.sources).map(([k, v]) => [k, v.species])));
console.log("kinds    :", tally((e) => (e.kinds.length ? e.kinds : "(none given)")));
console.log("names    :", { en: S.filter((e) => e.en).length, es: S.filter((e) => e.es).length, gbif: S.filter((e) => e.gbif).length });
const byGroupNames = {};
for (const e of S) { const g = (byGroupNames[e.group] ||= { n: 0, en: 0, es: 0, gbif: 0 }); g.n++; if (e.en) g.en++; if (e.es) g.es++; if (e.gbif) g.gbif++; }
console.table(byGroupNames);

// shape
const GROUPS = ["birds", "mammals", "fishes", "reptiles", "amphibians", "insects", "other"];
const FIELDS = ["slug", "sci", "en", "es", "group", "order", "family", "kinds", "gbif", "src"];
const slugs = new Set(), keys = new Map();
let prev = null;
for (const e of S) {
  if (JSON.stringify(Object.keys(e)) !== JSON.stringify(FIELDS)) fail(`fields of ${e.slug}: ${Object.keys(e)}`);
  if (e.slug !== e.sci.toLowerCase().replace(/\s+/g, "-")) fail(`slug ${e.slug}`);
  if (slugs.has(e.slug)) fail(`duplicate slug ${e.slug}`);
  slugs.add(e.slug);
  if (!/^[A-Z][a-z]+ [a-z][a-z-]+$/.test(e.sci)) fail(`not a binomial: ${e.sci}`);
  if (!GROUPS.includes(e.group)) fail(`group ${e.group}`);
  if (!Array.isArray(e.kinds) || !Array.isArray(e.src) || !e.src.length) fail(`kinds/src ${e.slug}`);
  for (const s of e.src) if (!reg.sources[s]) fail(`unknown source ${s}`);
  if (e.gbif !== null && !Number.isInteger(e.gbif)) fail(`gbif ${e.gbif}`);
  if (e.gbif) keys.set(e.gbif, [...(keys.get(e.gbif) || []), e.sci]);
  if (prev && (GROUPS.indexOf(prev.group) > GROUPS.indexOf(e.group) || (prev.group === e.group && prev.sci >= e.sci))) fail(`order: ${prev.sci} before ${e.sci}`);
  prev = e;
}
// Every source the register is built from. A source whose raw file is missing is left out by the build without an
// error, so its absence has to fail here.
const EXPECTED_SOURCES = ["avonet", "fishbase", "gnanadesikan2017", "soriano2020", "bisson2009", "sealifebase", "hedlund2026", "hawkes2025", "chowdhury2023", "li2026", "zhou2023", "dunn2019", "trochet2014"];
for (const k of EXPECTED_SOURCES) if (!reg.sources[k]) fail(`source ${k} is missing from the register`);
for (const k of Object.keys(reg.sources)) if (!EXPECTED_SOURCES.includes(k)) fail(`source ${k} is not in verify.mjs's list; add it there`);
for (const e of S) if (!e.order) fail(`no order: ${e.sci}`);
// Where a group rests on a checklist that codes every species, another source does not add to it: no seabird
// enters on Dunn et al.'s list, and a bird's only evidence is AVONET.
for (const e of S) if (e.group === "birds" && e.src.join() !== "avonet") fail(`bird with a source other than AVONET: ${e.sci} (${e.src})`);
for (const [k, v] of Object.entries(reg.sources)) {
  const n = S.filter((e) => e.src.includes(k)).length;
  if (n !== v.species) fail(`source ${k}: says ${v.species}, has ${n}`);
  for (const f of ["title", "citation", "licence", "url"]) if (!v[f]) fail(`source ${k} lacks ${f}`);
}
const dups = [...keys].filter(([, v]) => v.length > 1);
console.log(`GBIF keys: ${keys.size} distinct, ${dups.length} used twice`, dups.slice(0, 10));
if (dups.length) fail("duplicate GBIF keys");

// well-known migrants: [what, scientific names it may be filed under]
const MIGRANTS = [
  ["Arctic tern", ["Sterna paradisaea"]],
  ["Bar-tailed godwit", ["Limosa lapponica"]],
  ["Barn swallow", ["Hirundo rustica"]],
  ["White stork", ["Ciconia ciconia"]],
  ["Monarch butterfly", ["Danaus plexippus"]],
  ["Painted lady", ["Vanessa cardui"]],
  ["Humpback whale", ["Megaptera novaeangliae"]],
  ["Blue wildebeest", ["Connochaetes taurinus"]],
  ["Caribou / reindeer", ["Rangifer tarandus"]],
  ["Leatherback turtle", ["Dermochelys coriacea"]],
  ["Atlantic salmon", ["Salmo salar"]],
  ["European eel", ["Anguilla anguilla"]],
  ["Atlantic bluefin tuna", ["Thunnus thynnus"]],
  ["Straw-coloured fruit bat", ["Eidolon helvum"]],
  ["Globe skimmer dragonfly", ["Pantala flavescens"]],
  ["Green turtle", ["Chelonia mydas"]],
  ["Sperm whale", ["Physeter macrocephalus"]],
  ["Whale shark", ["Rhincodon typus"]],
  ["Common toad", ["Bufo bufo"]],
  ["Cotton bollworm moth", ["Helicoverpa armigera"]],
  ["Migratory locust", ["Locusta migratoria"]],
];
const bySci = new Map(S.map((e) => [e.sci, e]));
console.log("\nSpot check, well-known migrants");
console.table(MIGRANTS.map(([what, names]) => {
  const e = names.map((n) => bySci.get(n)).find(Boolean);
  if (!e) fail(`well-known migrant missing: ${what}`);
  return e ? { what, sci: e.sci, en: e.en, es: e.es, group: e.group, kinds: e.kinds.join(","), gbif: e.gbif, src: e.src.join(",") } : { what, sci: "MISSING (" + names.join("/") + ")" };
}));

// well-known residents must not be here (House Sparrow is 'partial' in AVONET, so it is expected to be present)
const RESIDENTS = ["Struthio camelus", "Struthio molybdophanes", "Apteryx australis", "Apteryx mantelli", "Apteryx owenii", "Apteryx haastii", "Apteryx rowi", "Strigops habroptila", "Opisthocomus hoazin", "Pavo cristatus", "Gorilla gorilla", "Pan troglodytes", "Ornithorhynchus anatinus", "Phascolarctos cinereus", "Amphiprion ocellaris"];
const present = RESIDENTS.filter((n) => bySci.has(n));
console.log("\nresidents that must be absent:", present.length ? present.map((n) => `${n} (${bySci.get(n).src})`) : "all absent");
if (present.some((n) => /^(Struthio|Apteryx)/.test(n))) fail("ostrich or kiwi is in the register");
// left out by a source's own rule
const RULED_OUT = [["Cetengraulis mysticetus", "FishBase marks it non-migratory"], ["Larus fuliginosus", "Dunn et al.'s seabird list is not used"]];
for (const [n, why] of RULED_OUT) if (bySci.has(n)) fail(`${n} is in the register (${why})`);
const sparrow = bySci.get("Passer domesticus");
console.log("House Sparrow:", sparrow ? `${sparrow.kinds} (${sparrow.src})` : "absent");

console.log(bad ? `\n${bad} check(s) failed` : "\nall checks passed");
process.exitCode = bad ? 1 : 0;
