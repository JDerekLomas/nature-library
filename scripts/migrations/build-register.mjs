// The Migrations register: every animal species an open dataset attests as migratory, with its evidence.
// Run from the project root:   node scripts/migrations/build-register.mjs [--offline] [--force-fetch] [--no-vernacular]
//   1. fetch.mjs   downloads the raw files (skipped when already in data/raw/migrations/)
//   2. prep.py     reads them into data/raw/migrations/work/records.jsonl (python3 with pandas, pyarrow, openpyxl)
//   3. this file   matches every name to the GBIF backbone (cached), merges the sources into one entry per
//                  species and writes data/migrations/register.json and data/migrations/register-notes.json
// --offline skips steps 1 and 2 and any GBIF request not already in the cache.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { fetchAll, RAW } from "./fetch.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const OUT = path.join(ROOT, "data/migrations");
const WORK = path.join(RAW, "work");
const args = new Set(process.argv.slice(2));
const OFFLINE = args.has("--offline");
const UA = { "User-Agent": process.env.MIGRATIONS_UA || "NatureLibrary/0.1 (https://thenaturelibrary.org)" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const localDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const today = localDate(new Date());

// ───────────── the sources (evidence that a species migrates) ─────────────
// Order matters: where sources disagree on a name, the first one listed here that has the species wins.
const SOURCES = {
  avonet: {
    title: "AVONET: morphological, ecological and geographical data for all birds (BirdLife taxonomy sheet)",
    citation: "Tobias, J. A. et al. (2022). AVONET: morphological, ecological and geographical data for all birds. Ecology Letters 25, 581–597. doi:10.1111/ele.13898. Data: doi:10.6084/m9.figshare.16586228",
    licence: "CC BY 4.0",
    url: "https://doi.org/10.6084/m9.figshare.16586228",
    rule: "Migration = 3 (kind 'full') or 2 (kind 'partial'); 1 (sedentary) and NA left out",
  },
  fishbase: {
    title: "FishBase, release 25.04 (species table, field AnaCat)",
    citation: "Froese, R. and D. Pauly (eds.) (2025). FishBase. World Wide Web electronic publication. www.fishbase.org, version 04/2025. Tables via rfishbase snapshots (C. Boettiger), huggingface.co/datasets/cboettig/fishbase",
    licence: "CC BY-NC 4.0",
    url: "https://www.fishbase.org",
    rule: "AnaCat is anadromous, catadromous, amphidromous, potamodromous, oceanodromous, limnodromous, diadromous or oceano-estuarine; blank, 'non-migratory', 'unknown' and values ending in '?' left out",
  },
  gnanadesikan2017: {
    title: "Data from: Evolution of mammalian migrations for refuge, breeding, and food",
    citation: "Gnanadesikan, G. E., Pearse, W. D. & Shaw, A. K. (2017). Evolution of mammalian migrations for refuge, breeding, and food. Ecology and Evolution 7, 5891–5900. doi:10.1002/ece3.3120. Data: Dryad, doi:10.5061/dryad.78v5j",
    licence: "CC0 1.0",
    url: "https://doi.org/10.5061/dryad.78v5j",
    rule: "Movement = M (migratory); kinds from Migratory type: B breeding, R refuge, T tracking (U, unknown type, gives no kind)",
  },
  soriano2020: {
    title: "Source data of: Migrant birds and mammals live faster than residents (mammals only)",
    citation: "Soriano-Redondo, A., Gutiérrez, J. S., Hodgson, D. & Bearhop, S. (2020). Migrant birds and mammals live faster than residents. Nature Communications 11, 5719. doi:10.1038/s41467-020-19256-0",
    licence: "CC BY 4.0",
    url: "https://doi.org/10.1038/s41467-020-19256-0",
    rule: "Class = Mammal and Mig_bi = 1 (its bird rows, coded from Eyres et al. 2017, are not used)",
  },
  bisson2009: {
    title: "Table S1 of: Evidence for repeated independent evolution of migration in the largest family of bats",
    citation: "Bisson, I.-A., Safi, K. & Holland, R. A. (2009). Evidence for repeated independent evolution of migration in the largest family of bats. PLoS ONE 4(10), e7504. doi:10.1371/journal.pone.0007504",
    licence: "CC BY",
    url: "https://doi.org/10.1371/journal.pone.0007504",
    rule: "Migration = 1 (kind 'regional') or 2 (kind 'long-distance'); 0 (sedentary) left out",
  },
  sealifebase: {
    title: "SeaLifeBase, release 25.04 (species table, field AnaCat)",
    citation: "Palomares, M. L. D. and D. Pauly (eds.) (2025). SeaLifeBase. World Wide Web electronic publication. www.sealifebase.org, version 04/2025. Tables via rfishbase snapshots (C. Boettiger), huggingface.co/datasets/cboettig/fishbase",
    licence: "CC BY-NC 4.0",
    url: "https://www.sealifebase.org",
    rule: "same as FishBase: AnaCat filled and not 'non-migratory'",
  },
  hedlund2026: {
    title: "Data set S2 of: Flight of the dragons: a global review of migration in Odonata",
    citation: "Hedlund, J. S. U., Menz, M., Chapman, J. W. & Hayward, A. (2026). Flight of the dragons: a global review of migration in Odonata. Biological Reviews 101, 2134–2157. doi:10.1002/brv.70170",
    licence: "CC BY",
    url: "https://doi.org/10.1002/brv.70170",
    rule: "Migrant status = 'Migrant'; 'Possible migrant' left out; kinds 'multigenerational' and 'altitudinal' from the sheet's two flags",
  },
  hawkes2025: {
    title: "Table S3 of: Lords of the flies: dipteran migrants are diverse, abundant and ecologically important",
    citation: "Hawkes, W. L., Menz, M. H. M. & Wotton, K. R. (2025). Lords of the flies: dipteran migrants are diverse, abundant and ecologically important. Biological Reviews 100, 1635–1659. doi:10.1111/brv.70017",
    licence: "CC BY",
    url: "https://doi.org/10.1111/brv.70017",
    rule: "every row of 'Known migratory species' that is a full species name; genus-only, 'sp.' and 'Unknown' rows left out",
  },
  chowdhury2023: {
    title: "Seasonal suitability maps of migratory butterflies",
    citation: "Chowdhury, S. (2023). Seasonal suitability maps of migratory butterflies [Data set]. Zenodo. doi:10.5281/zenodo.10029917",
    licence: "CC BY 4.0",
    url: "https://doi.org/10.5281/zenodo.10029917",
    rule: "every species that has a seasonal map in the archive (read from the file list; the rasters are not downloaded)",
  },
  li2026: {
    title: "Data for: Migratory butterflies and their non-migratory congeners (version 4), species table",
    citation: "Li, H., Liang, Q., Chan, W.-P., Xie, Z., Clarke, R. & Chowdhury, S. (2026). Data for: Migratory butterflies and their non-migratory congeners (version 4) [Data set]. Zenodo. doi:10.5281/zenodo.25508827. The migrants are those listed in Chowdhury, S., Fuller, R. A., Dingle, H., Chapman, J. W. & Zalucki, M. P. (2021). Migration in butterflies: a global overview. Biological Reviews 96, 1462–1483. doi:10.1111/brv.12714",
    licence: "CC BY 4.0",
    url: "https://doi.org/10.5281/zenodo.25508827",
    rule: "role = 'migratory' in species_table_all.csv; the rows with role 'non-migratory' (congeners the study compares the migrants with) left out",
  },
  zhou2023: {
    title: "Table S1 of: Long-term insect censuses capture progressive loss of ecosystem functioning in East Asia",
    citation: "Zhou, Y., Zhang, H., Liu, D., Khashaveh, A., Li, Q., Wyckhuys, K. A. G. & Wu, K. (2023). Long-term insect censuses capture progressive loss of ecosystem functioning in East Asia. Science Advances 9(5), eade9341. doi:10.1126/sciadv.ade9341",
    licence: "CC BY-NC 4.0",
    url: "https://doi.org/10.1126/sciadv.ade9341",
    rule: "every one of the 98 species in Table S1 ('migratory' herbivores and natural enemies taken in a high-altitude searchlight trap on Beihuang island, Bohai Strait, 2003–2020); a subspecies is entered as its species",
  },
  dunn2019: {
    title: "Appendix 2 (MiCO species list) of: The importance of migratory connectivity for global ocean policy; marine mammals, sea turtles and fishes only",
    citation: "Dunn, D. C., Harrison, A.-L., Curtice, C., DeLand, S., Donnelly, B., Fujioka, E., Heywood, E., Kot, C. Y., Poulin, S., Whitten, M. et al. (2019). The importance of migratory connectivity for global ocean policy. Proceedings of the Royal Society B 286, 20191472. doi:10.1098/rspb.2019.1472. Electronic supplementary material: doi:10.6084/m9.figshare.9786278",
    licence: "CC BY 4.0",
    url: "https://doi.org/10.1098/rspb.2019.1472",
    rule: "every row of the marine mammal, sea turtle and fish lists of Appendix 2, the paper's 'list of migratory megavertebrate species'; a fish FishBase marks 'non-migratory' is left out; the seabird list is not used; only the family and scientific name are read",
  },
  trochet2014: {
    title: "Supplementary material 1 of: A database of life-history traits of European amphibians",
    citation: "Trochet, A., Moulherat, S., Calvez, O., Stevens, V. M., Clobert, J. & Schmeller, D. S. (2014). A database of life-history traits of European amphibians. Biodiversity Data Journal 2, e4123. doi:10.3897/BDJ.2.e4123",
    licence: "CC BY 4.0",
    url: "https://doi.org/10.3897/BDJ.2.e4123",
    rule: "the database records a migration for the species: 'Migration stage adult' or 'Migration stage during breeding season' is 1, or a mean, maximum or minimal migration distance is given; species with all five fields 'DD' (data deficient) or 0 left out",
  },
};
const PRIORITY = Object.keys(SOURCES);
// The raw file whose download date is reported as each source's "fetched" date.
const RAW_FILE = {
  avonet: "avonet/AVONET_Supplementary_dataset_1.xlsx", fishbase: "fishbase/species.parquet",
  gnanadesikan2017: "gnanadesikan2017/mammals_data.csv", soriano2020: "soriano2020/41467_2020_19256_MOESM4_ESM.csv",
  bisson2009: "bisson2009/pone.0007504.s001.doc", sealifebase: "sealifebase/species.parquet", hedlund2026: "hedlund2026/BRV-101-2134-s002.xlsx",
  hawkes2025: "hawkes2025/BRV-100-1635-s001.xlsx", chowdhury2023: "butterflies_chowdhury2023/zip_central_directory.bin",
  li2026: "li2026/species_and_season_tables.zip", zhou2023: "zhou2023/sciadv.ade9341_sm.pdf",
  dunn2019: "dunn2019/rspb20191472supp1.pdf", trochet2014: "trochet2014/biodiversity_data_journal-2-e4123-s001.xlsx",
};
const NAME_SOURCES = {
  ioc: { title: "IOC World Bird List v15.2, multilingual version (English and Spanish bird names)", citation: "Gill, F., Donsker, D. & Rasmussen, P. (Eds) (2026). IOC World Bird List (v15.2). Multilingual version maintained by P. Kovalik.", licence: "CC BY 3.0", url: "https://www.worldbirdnames.org" },
  ebird: { title: "eBird/Clements Checklist, as already held in data/birds.json (bird names the IOC list did not resolve)", citation: "Clements, J. F. et al. The eBird/Clements Checklist of Birds of the World. Cornell Lab of Ornithology.", licence: "eBird terms of use", url: "https://www.birds.cornell.edu/clementschecklist/" },
  fishbase: { title: "FishBase 25.04: FBname (English) and common-names table (Spanish)", citation: SOURCES.fishbase.citation, licence: "CC BY-NC 4.0", url: "https://www.fishbase.org" },
  sealifebase: { title: "SeaLifeBase 25.04: FBname (English) and common-names table (Spanish)", citation: SOURCES.sealifebase.citation, licence: "CC BY-NC 4.0", url: "https://www.sealifebase.org" },
  mdd: { title: "Mammal Diversity Database, as already held in data/checklists/mammals.json (English mammal names)", citation: "Mammal Diversity Database. American Society of Mammalogists. www.mammaldiversity.org", licence: "CC BY 4.0", url: "https://www.mammaldiversity.org" },
  col: { title: "Catalogue of Life (The Reptile Database sector; ITIS sector for amphibians), as already held in data/checklists/reptiles.json and amphibians.json (English reptile and amphibian names)", citation: "Catalogue of Life, 2026-10-14 release, via ChecklistBank.", licence: "CC BY 4.0", url: "https://www.catalogueoflife.org" },
  gnanadesikan2017: { title: "IUCN common name carried in Gnanadesikan et al. 2017 (English, first name listed)", citation: SOURCES.gnanadesikan2017.citation, licence: "CC0 1.0", url: SOURCES.gnanadesikan2017.url },
  gbif: { title: "GBIF Backbone Taxonomy vernacular names (English and Spanish, only where no source above had one); also the species keys and, outside birds and fishes, the accepted name, order and family", citation: "GBIF Secretariat. GBIF Backbone Taxonomy. Checklist dataset doi:10.15468/39omei, accessed via api.gbif.org on " + today, licence: "CC BY 4.0", url: "https://www.gbif.org/dataset/d7dddbf4-2cf0-4f39-9b2a-bb099caae36c" },
};
const GROUPS = ["birds", "mammals", "fishes", "reptiles", "amphibians", "insects", "other"];
const KINDS = ["full", "partial", "anadromous", "catadromous", "amphidromous", "potamodromous", "oceanodromous", "limnodromous", "diadromous", "oceano-estuarine", "breeding", "refuge", "tracking", "long-distance", "regional", "multigenerational", "altitudinal"];
// What class GBIF must report for a match to be trusted (reptiles are split into several classes in the backbone).
const CLASS_OK = {
  birds: (c) => c === "Aves",
  mammals: (c) => c === "Mammalia",
  insects: (c) => c === "Insecta",
  reptiles: (c) => !c || ["Testudines", "Squamata", "Crocodylia", "Sphenodontia", "Reptilia"].includes(c),
  amphibians: (c) => c === "Amphibia",
  fishes: (c) => !c || !["Aves", "Mammalia", "Insecta", "Amphibia", "Testudines", "Squamata", "Crocodylia"].includes(c),
  other: () => true,
};

// ───────────── steps 1 and 2 ─────────────
if (!OFFLINE) {
  console.log("Fetching raw files");
  const failed = await fetchAll({ force: args.has("--force-fetch") });
  if (failed.length) console.log(`  ${failed.length} file(s) could not be fetched; those sources will be left out`);
  console.log("Reading raw files (prep.py)");
  const r = spawnSync("python3", [path.join(ROOT, "scripts/migrations/prep.py")], { cwd: ROOT, stdio: "inherit" });
  if (r.status !== 0) throw new Error("prep.py failed");
}
const records = fs.readFileSync(path.join(WORK, "records.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
const prep = JSON.parse(fs.readFileSync(path.join(WORK, "prep-report.json"), "utf8"));
console.log(`${records.length} source records`);

// ───────────── GBIF, politely: at most 8 requests a second, cached on disk ─────────────
let nextSlot = 0;
let gbifFailures = 0;
async function gbif(url) {
  for (let i = 0; i < 8; i++) {
    const now = Date.now();
    const wait = Math.max(0, nextSlot - now);
    nextSlot = Math.max(now, nextSlot) + 130;
    if (wait) await sleep(wait);
    try {
      const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(30000) });
      if (r.ok) return await r.json();
      if (r.status === 404) return null;
      if (r.status === 429 || r.status >= 500) await sleep(15000);
    } catch {}
    await sleep(3000 * (i + 1));
  }
  gbifFailures++;
  return undefined; // not cached, so the next run asks again
}
function loadCache(file) {
  const m = new Map();
  if (fs.existsSync(file)) for (const l of fs.readFileSync(file, "utf8").split("\n")) if (l) { const j = JSON.parse(l); m.set(j.k, j.v); }
  return m;
}
async function pool(items, n, fn) {
  let i = 0, done = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < items.length) {
      const it = items[i++];
      await fn(it);
      if (++done % 250 === 0) process.stdout.write(`\r  ${done}/${items.length}  `);
    }
  }));
  if (items.length >= 250) process.stdout.write(`\r  ${items.length}/${items.length}  \n`);
}

// What is kept of a GBIF match, and the rule for trusting it: an exact match (or a fuzzy one GBIF scores 95 or more)
// at species rank, in the class the source says the animal belongs to.
const slim = (j) => j && { usageKey: j.usageKey, acceptedUsageKey: j.acceptedUsageKey, speciesKey: j.speciesKey, canonicalName: j.canonicalName, species: j.species, rank: j.rank, status: j.status, matchType: j.matchType, confidence: j.confidence, class: j.class, order: j.order, family: j.family };
const acceptable = (m, group) => m && m.usageKey && m.rank === "SPECIES" && (m.matchType === "EXACT" || (m.matchType === "FUZZY" && m.confidence >= 95)) && CLASS_OK[group](m.class) && (m.status === "ACCEPTED" || m.status === "DOUBTFUL" || (m.status === "SYNONYM" && (m.speciesKey || m.acceptedUsageKey)));
const MATCH_CACHE = path.join(RAW, "gbif-match-cache.jsonl");
const matchCache = loadCache(MATCH_CACHE);
const hintParam = (r) => (r.hint ? `&class=${r.hint}` : r.group === "fishes" || r.group === "reptiles" ? "&phylum=Chordata" : "");
const matchKey = (r) => `${r.sci}|${hintParam(r)}`;
{
  const todo = new Map();
  for (const r of records) if (!matchCache.has(matchKey(r))) todo.set(matchKey(r), r);
  if (todo.size && OFFLINE) console.log(`  offline: ${todo.size} names have no cached GBIF match and stay unmatched`);
  if (todo.size && !OFFLINE) {
    console.log(`Matching ${todo.size} names to the GBIF backbone`);
    const out = fs.createWriteStream(MATCH_CACHE, { flags: "a" });
    await pool([...todo.values()], 6, async (r) => {
      const j = await gbif(`https://api.gbif.org/v1/species/match?name=${encodeURIComponent(r.sci)}&kingdom=Animalia&strict=true${hintParam(r)}`);
      if (j === undefined) return;
      const v = slim(j);
      matchCache.set(matchKey(r), v);
      out.write(JSON.stringify({ k: matchKey(r), v }) + "\n");
    });
    await new Promise((res) => out.end(res));
  }
}

// Second pass, without strict=true, for names the strict pass could not place: it lets GBIF correct a misspelt
// genus (several review tables carry typos). The same acceptance rule applies to what comes back.
{
  const todo = new Map();
  for (const r of records) if (matchCache.has(matchKey(r)) && !acceptable(matchCache.get(matchKey(r)), r.group) && !matchCache.has(matchKey(r) + "|loose")) todo.set(matchKey(r), r);
  if (todo.size && !OFFLINE) {
    console.log(`Second pass (not strict) for ${todo.size} names`);
    const out = fs.createWriteStream(MATCH_CACHE, { flags: "a" });
    await pool([...todo.values()], 4, async (r) => {
      const j = await gbif(`https://api.gbif.org/v1/species/match?name=${encodeURIComponent(r.sci)}&kingdom=Animalia${hintParam(r)}`);
      if (j === undefined) return;
      matchCache.set(matchKey(r) + "|loose", slim(j));
      out.write(JSON.stringify({ k: matchKey(r) + "|loose", v: slim(j) }) + "\n");
    });
    await new Promise((res) => out.end(res));
  }
}

// The rule for a confident match. A synonym resolves to the accepted *species* (speciesKey): GBIF's
// acceptedUsageKey is sometimes a nominate subspecies, which is not a species page.
const rejected = [];
const secondPass = [];
function edits(a, b) { // optimal string alignment distance
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
function resolve(r) {
  let m = matchCache.get(matchKey(r));
  let loose = false;
  if (!acceptable(m, r.group)) {
    const m2 = matchCache.get(matchKey(r) + "|loose");
    // GBIF's score alone lets through look-alikes (thermineri -> terminalis), so the second pass must also be
    // within two edits (insert, delete, substitute or swap neighbours) of the name as the source spelt it.
    if (acceptable(m2, r.group) && edits(r.sci, m2.canonicalName || "") <= 2) { m = m2; loose = true; }
  }
  if (!m || !m.usageKey) return null;
  if (!acceptable(m, r.group)) {
    const why = m.rank !== "SPECIES" ? `rank ${m.rank}` : !(m.matchType === "EXACT" || (m.matchType === "FUZZY" && m.confidence >= 95)) ? `${m.matchType} ${m.confidence}` : !CLASS_OK[r.group](m.class) ? `class ${m.class}` : `status ${m.status}`;
    rejected.push({ sci: r.sci, src: r.src, why });
    return null;
  }
  const g = m.status !== "SYNONYM"
    ? { key: m.usageKey, name: m.canonicalName, order: m.order, family: m.family, via: m.matchType === "FUZZY" ? "fuzzy" : "exact" }
    : { key: m.speciesKey || m.acceptedUsageKey, name: m.species || null, order: m.order, family: m.family, via: "synonym" };
  if (loose) secondPass.push({ sci: r.sci, src: r.src, gbif_name: g.name, matched: m.canonicalName, matchType: m.matchType, confidence: m.confidence });
  return g;
}

// ───────────── merge: one entry per accepted species ─────────────
const byPriority = (a, b) => PRIORITY.indexOf(a.src) - PRIORITY.indexOf(b.src) || a.sci.localeCompare(b.sci);
const buckets = new Map();
const ownName = (group) => group === "birds" || group === "fishes";
// The world checklist each of those two groups rests on. A bird or fish that only another source lists is not a
// checklist species: its names are folded like any other group's, and it is shown under GBIF's accepted name when
// that differs from the source's spelling.
const CHECKLIST = { birds: "avonet", fishes: "fishbase" };
for (const r of records) {
  r.g = resolve(r);
  // Birds and fishes meet on the GBIF key. The rest meet on GBIF's accepted name, which is what they are shown under;
  // the backbone has a few accepted names twice (two keys), and the name is what must be unique here.
  const k = !r.g ? "s" + r.sci : ownName(r.group) || !r.g.name ? "g" + r.g.key : "n" + r.g.name;
  if (!buckets.has(k)) buckets.set(k, []);
  buckets.get(k).push(r);
}
const notes = { folded: [], kept_apart: [], two_gbif_keys: [], unmatched: [], group_conflicts: [], names_from_gbif: { en: [], es: [] } };

// Birds and fishes each rest on one world checklist (AVONET/BirdLife, FishBase). Where that checklist counts two
// species and GBIF's backbone counts one, both stay in the register: the one GBIF accepts under that name keeps the
// key (and any other source's record of it); the other stands alone with gbif null, so no key is used twice.
const sets = []; // { recs, g }
for (const [k, all] of buckets) {
  const recs = all.sort(byPriority);
  const group = recs[0].group;
  const leadNames = [...new Set(recs.filter((r) => r.src === recs[0].src).map((r) => r.sci))];
  if (k.startsWith("n")) {
    const keys = [...new Set(recs.map((r) => r.g.key))];
    const g = (recs.find((r) => r.g.via !== "synonym") || recs[0]).g; // the key the name itself matched
    if (keys.length > 1) notes.two_gbif_keys.push({ name: g.name, keys, used: g.key });
    sets.push({ recs, g });
    continue;
  }
  if (!k.startsWith("g") || leadNames.length < 2 || !ownName(group) || recs[0].src !== CHECKLIST[group]) { sets.push({ recs, g: recs[0].g }); continue; }
  const accepted = (n) => recs.find((r) => r.sci === n && r.g.via !== "synonym");
  // GBIF accepts neither name (it files them under a third): the key goes to the one that shares GBIF's species epithet.
  const stem = (n) => (n || "").split(" ")[1]?.replace(/(ous|oa|us|um|is|ii|ae|a|e|i)$/, "") || "";
  const sameEpithet = leadNames.filter((n) => stem(n) && stem(n) === stem(recs[0].g.name));
  const holder = leadNames.find((n) => accepted(n) && accepted(n).g.via === "exact") || leadNames.find(accepted) || (sameEpithet.length === 1 ? sameEpithet[0] : null);
  const rest = recs.filter((r) => !leadNames.includes(r.sci));
  for (const n of leadNames) {
    const mine = recs.filter((r) => r.sci === n);
    if (n === holder) sets.push({ recs: [...mine, ...rest].sort(byPriority), g: mine[0].g });
    else sets.push({ recs: mine, g: null, apart: true });
  }
  if (!holder && rest.length) sets.push({ recs: rest, g: rest[0].g });
  notes.kept_apart.push({ gbif: recs[0].g.key, gbif_name: recs[0].g.name, checklist: recs[0].src, names: leadNames, key_goes_to: holder || (rest.length ? rest[0].sci : null) });
}

const species = [];
for (const { recs, g, apart } of sets) {
  const group = recs[0].group;
  if (recs.some((r) => r.group !== group)) notes.group_conflicts.push({ names: [...new Set(recs.map((r) => r.sci))], groups: [...new Set(recs.map((r) => `${r.src}:${r.group}`))] });
  // Name: birds and fishes keep the name of their checklist (AVONET/BirdLife, FishBase). Everything else
  // takes GBIF's accepted name, because those sources span 2009 to 2026 and spell and place species differently.
  const top = recs.filter((r) => r.src === recs[0].src);
  const lead = (g && top.find((r) => r.sci === g.name)) || top[0];
  const own = (ownName(group) && (recs[0].src === CHECKLIST[group] || !g || !g.name || g.name === lead.sci)) || !g || !g.name;
  const sci = own ? lead.sci : g.name;
  const first = (f) => { for (const r of [lead, ...recs]) if (r[f]) return r[f]; return null; };
  const e = {
    slug: sci.toLowerCase().replace(/\s+/g, "-"),
    sci,
    en: first("en"),
    es: first("es"),
    group,
    order: (own ? first("order") || (recs[0].src !== CHECKLIST[group] && g && g.order) : g.order || first("order")) || null,
    family: (own ? first("family") || (recs[0].src !== CHECKLIST[group] && g && g.family) : g.family || first("family")) || null,
    kinds: KINDS.filter((k) => recs.some((r) => r.kinds.includes(k))).concat([...new Set(recs.flatMap((r) => r.kinds))].filter((k) => !KINDS.includes(k)).sort()),
    gbif: g ? g.key : null,
    src: PRIORITY.filter((s) => recs.some((r) => r.src === s)),
  };
  // A name GBIF could place only as far as a family or order, from a source that gives no order: take that much from GBIF.
  if (!g && (!e.order || !e.family)) {
    const hr = matchCache.get(matchKey(lead));
    if (hr && CLASS_OK[group](hr.class)) { e.order = e.order || hr.order || null; e.family = e.family || hr.family || null; }
  }
  species.push(e);
  const names = [...new Set(recs.map((r) => r.sci))];
  if (names.length > 1 || names[0] !== sci) notes.folded.push({ sci, gbif: e.gbif, source_names: Object.fromEntries(e.src.map((s) => [s, [...new Set(recs.filter((r) => r.src === s).map((r) => r.sci))]])) });
  if (!g && !apart) notes.unmatched.push({ sci, group, src: e.src });
}

// ───────────── common names GBIF holds, for entries no source named ─────────────
if (!args.has("--no-vernacular")) {
  const VERN_CACHE = path.join(RAW, "gbif-vernacular-cache.jsonl");
  const vernCache = loadCache(VERN_CACHE);
  const need = species.filter((e) => e.gbif && (!e.en || !e.es));
  const todo = need.filter((e) => !vernCache.has(String(e.gbif)));
  if (todo.length && !OFFLINE) {
    console.log(`Asking GBIF for common names of ${todo.length} species no source named`);
    const out = fs.createWriteStream(VERN_CACHE, { flags: "a" });
    await pool(todo, 6, async (e) => {
      const j = await gbif(`https://api.gbif.org/v1/species/${e.gbif}/vernacularNames?limit=500`);
      if (j === undefined) return;
      const v = ((j && j.results) || []).filter((x) => x.language === "eng" || x.language === "spa").map((x) => [x.language, x.vernacularName]);
      vernCache.set(String(e.gbif), v);
      out.write(JSON.stringify({ k: String(e.gbif), v }) + "\n");
    });
    await new Promise((res) => out.end(res));
  }
  // The name most of GBIF's source checklists agree on (case ignored); ties go to the alphabetically first.
  const pick = (list, lang) => {
    const tally = new Map();
    for (const [l, raw] of list) {
      const n = String(raw || "").replace(/\s+/g, " ").trim();
      if (l !== lang || !n || n.length > 60 || /[\[\]();,\/]| or /.test(n)) continue;
      const k = n.toLowerCase();
      if (!tally.has(k)) tally.set(k, new Map());
      tally.get(k).set(n, (tally.get(k).get(n) || 0) + 1);
    }
    const best = [...tally.entries()].map(([k, forms]) => [k, [...forms.values()].reduce((a, b) => a + b, 0), forms]).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
    if (!best) return null;
    return [...best[2].entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
  };
  for (const e of need) {
    const list = vernCache.get(String(e.gbif));
    if (!list) continue;
    if (!e.en) { const n = pick(list, "eng"); if (n) { e.en = n; notes.names_from_gbif.en.push(e.slug); } }
    if (!e.es) { const n = pick(list, "spa"); if (n) { e.es = n; notes.names_from_gbif.es.push(e.slug); } }
  }
}

// ───────────── write ─────────────
species.sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || (a.sci < b.sci ? -1 : a.sci > b.sci ? 1 : 0));
const slugs = new Set();
for (const e of species) { if (slugs.has(e.slug)) throw new Error("duplicate slug " + e.slug); slugs.add(e.slug); }

const sources = {};
for (const k of PRIORITY) {
  const n = species.filter((e) => e.src.includes(k)).length;
  if (n) sources[k] = { ...SOURCES[k], fetched: localDate(new Date(Math.min(Date.now(), fs.statSync(path.join(RAW, RAW_FILE[k])).mtimeMs))), species: n };
}
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, "register.json"), JSON.stringify({ built: today, sources, nameSources: NAME_SOURCES, species }));
const dupKeys = [...species.reduce((m, e) => (e.gbif && m.set(e.gbif, (m.get(e.gbif) || 0) + 1), m), new Map())].filter(([, n]) => n > 1);
fs.writeFileSync(path.join(OUT, "register-notes.json"), JSON.stringify({
  built: today,
  about: "Side notes to register.json: what was folded together, what GBIF could not place, and what each source left out. Not needed to show the register.",
  sources_left_out: prep.skipped_sources,
  folded: notes.folded,
  kept_apart: notes.kept_apart,
  two_gbif_keys_for_one_name: notes.two_gbif_keys,
  no_gbif_match: notes.unmatched,
  gbif_matches_rejected: rejected,
  matched_on_second_pass: secondPass,
  group_conflicts: notes.group_conflicts,
  names_from_gbif: notes.names_from_gbif,
  prep: prep.notes,
}, null, 1));

// ───────────── report ─────────────
const count = (f) => species.reduce((m, e) => { for (const k of [].concat(f(e))) m[k] = (m[k] || 0) + 1; return m; }, {});
console.log(`\n${species.length} species -> data/migrations/register.json (${(fs.statSync(path.join(OUT, "register.json")).size / 1e6).toFixed(2)} MB)`);
console.log("by group:", count((e) => e.group));
console.log("by source:", count((e) => e.src));
console.log(`with GBIF key: ${species.filter((e) => e.gbif).length}; without: ${notes.unmatched.length}; duplicate keys: ${dupKeys.length}`);
console.log(`English name: ${species.filter((e) => e.en).length}; Spanish name: ${species.filter((e) => e.es).length}`);
console.log(`names folded into another entry or renamed to GBIF's accepted name: ${notes.folded.length}`);
console.log(`checklist species GBIF lumps, kept apart: ${notes.kept_apart.length} cases`);
if (gbifFailures) console.log(`${gbifFailures} GBIF request(s) failed after retries; run again to fill them in`);
