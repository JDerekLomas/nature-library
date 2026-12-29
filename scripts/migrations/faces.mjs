// A picture for every species in the Migrations room, with its credit. Openly licensed pictures only.
// Writes data/migrations/faces.json: { slug: { img, attribution, src, inat?, link?, specimen? } }. Keeps what it has.
//
// Where a picture comes from, in this order:
//  1. iNaturalist: the species' own photo. The iNaturalist taxon is found through Wikidata, which links a GBIF
//     key (or a scientific name) to it, and thirty species are read in one call. The photo iNaturalist shows first
//     is taken if its licence is open, else the first open one further down.
//  2. iNaturalist searched by name, for species Wikidata does not link.
//  3. Wikimedia Commons: the image Wikidata gives for the species, with the author and licence Commons records.
//  4. GBIF: a photograph attached to an occurrence record under an open licence; a field photograph if there is
//     one, else a museum specimen (marked `specimen`).
// A species none of these has a picture for stays without one and is listed at the end.
//
// Run: node scripts/migrations/faces.mjs            add pictures for species that have none
//      node scripts/migrations/faces.mjs --check    also request every picture and drop the ones that do not load
//      node scripts/migrations/faces.mjs --no-search  skip step 2 (one call a second, the slow step)
// Answers from Wikidata are kept in data/raw/migrations/faces-cache/ so a rerun is quick.
import fs from "node:fs";
import { createHash } from "node:crypto";

const OUT = "data/migrations/faces.json";
const CACHE = "data/raw/migrations/faces-cache";
const CHECK = process.argv.includes("--check");
const NO_SEARCH = process.argv.includes("--no-search");
const ONLY = process.argv.find((a) => a.startsWith("--only="))?.slice(7).split(","); // look for pictures for these slugs alone
const UA = { "User-Agent": "species-pictures/1.0" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const read = (f, d) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : d);
const chunks = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
fs.mkdirSync(CACHE, { recursive: true });

const register = read("data/migrations/register.json", { species: [] }).species;
const tracked = read("data/migrations/tracks-index.json", { species: [] }).species;
const links = read("data/migrations/track-links.json", {});
const faces = read(OUT, {});
const bad = new Set(read(`${CACHE}/dead.json`, [])); // pictures that did not load when checked
const save = () => fs.writeFileSync(OUT, JSON.stringify(Object.fromEntries(Object.entries(faces).sort(([a], [b]) => a.localeCompare(b))), null, 1));

// every species that needs a picture: the register, and tracked species under the slug of their track file
const bySlug = new Map(register.map((m) => [m.slug, m]));
const wanted = new Map();
for (const m of register) wanted.set(m.slug, { slug: m.slug, sci: m.sci, gbif: m.gbif ?? null });
for (const t of tracked) {
  if (wanted.has(t.slug)) continue;
  // a study's older name for a species the register lists: the register's name and key are tried as well
  const m = bySlug.get(links[t.slug] ?? "");
  wanted.set(t.slug, { slug: t.slug, sci: t.sci, gbif: m?.gbif ?? null, also: m?.sci });
}
// a name a picture source files the species under, where neither the register nor the study uses it
const OTHER_NAMES = { "phalacrocorax-pelagicus": "Urile pelagicus" };
for (const [slug, name] of Object.entries(OTHER_NAMES)) if (wanted.has(slug)) wanted.get(slug).also ??= name;
const missing = () => [...wanted.values()].filter((w) => !faces[w.slug] && (!ONLY || ONLY.includes(w.slug)));
console.log(`${wanted.size} species, ${missing().length} without a picture`);

async function getJson(url, init = {}, tries = 4) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { ...init, headers: { ...UA, ...init.headers }, signal: AbortSignal.timeout(60000) });
      if (r.status === 429 || r.status >= 500) {
        await sleep(Number(r.headers.get("retry-after")) * 1000 || 15000 * (i + 1));
        continue;
      }
      if (!r.ok) return null;
      return await r.json();
    } catch {
      await sleep(4000 * (i + 1));
    }
  }
  return null;
}

// ---- Wikidata: GBIF key or scientific name -> iNaturalist taxon id and Commons image
const wd = read(`${CACHE}/wikidata.json`, {}); // slug -> { inat: [ids], img: [urls] } ({} when asked and nothing found)
async function sparql(values, prop) {
  const q = `SELECT ?v ?inat ?img WHERE { VALUES ?v { ${values.map((v) => JSON.stringify(String(v))).join(" ")} } ?item wdt:${prop} ?v. OPTIONAL { ?item wdt:P3151 ?inat } OPTIONAL { ?item wdt:P18 ?img } }`;
  const j = await getJson("https://query.wikidata.org/sparql", { method: "POST", headers: { Accept: "application/sparql-results+json", "Content-Type": "application/x-www-form-urlencoded" }, body: "query=" + encodeURIComponent(q) });
  const out = new Map();
  for (const b of j?.results?.bindings ?? []) {
    const o = out.get(b.v.value) ?? { inat: new Set(), img: new Set() };
    if (b.inat) o.inat.add(Number(b.inat.value));
    if (b.img) o.img.add(b.img.value);
    out.set(b.v.value, o);
  }
  return j ? out : null;
}
async function askWikidata() {
  const put = (slug, o) => {
    const cur = wd[slug] ?? { inat: [], img: [] };
    wd[slug] = { inat: [...new Set([...cur.inat, ...(o ? o.inat : [])])], img: [...new Set([...cur.img, ...(o ? o.img : [])])] };
  };
  const todo = missing().filter((w) => !wd[w.slug]);
  if (!todo.length) return;
  // by GBIF key (P846)
  for (const part of chunks(todo.filter((w) => w.gbif), 200)) {
    const res = await sparql(part.map((w) => w.gbif), "P846");
    if (!res) continue;
    for (const w of part) put(w.slug, res.get(String(w.gbif)));
    await sleep(1200);
  }
  // by scientific name (P225), for those the key did not link to an iNaturalist taxon
  const names = todo.flatMap((w) => (wd[w.slug]?.inat.length ? [] : [w.sci, w.also].filter(Boolean).map((n) => [w.slug, n])));
  for (const part of chunks(names, 200)) {
    const res = await sparql(part.map(([, n]) => n), "P225");
    if (!res) continue;
    for (const [slug, n] of part) put(slug, res.get(n));
    await sleep(1200);
  }
  fs.writeFileSync(`${CACHE}/wikidata.json`, JSON.stringify(wd));
}

// ---- iNaturalist
const INAT = "https://api.inaturalist.org/v1";
const epithet = (n) => n.trim().toLowerCase().split(/\s+/)[1] ?? "";
/** Is this iNaturalist taxon the species we asked for? The same name, or the same epithet under another genus. */
function same(t, w) {
  if (!t || !["species", "subspecies", "hybrid", "form", "variety"].includes(t.rank)) return false;
  const name = t.name.toLowerCase();
  for (const sci of [w.sci, w.also].filter(Boolean)) {
    const s = sci.toLowerCase();
    if (name === s || name.startsWith(s + " ")) return true;
    const [a, b] = [epithet(name), epithet(s)];
    const stem = Math.max(4, Math.min(a.length, b.length) - 2);
    if (t.rank === "species" && a && b && a.slice(0, stem) === b.slice(0, stem)) return true;
  }
  return false;
}
function inatPhoto(t) {
  const list = [t.default_photo, ...(t.taxon_photos ?? []).map((x) => x.photo)].filter((p) => p?.license_code && p.medium_url);
  for (const p of list) {
    const img = p.medium_url.replace("/medium.", "/large.");
    if (!bad.has(img)) return { img, attribution: p.attribution, src: "inaturalist", inat: t.id };
  }
  return null;
}
async function inatByIds() {
  const want = new Map(); // id -> [wanted]
  for (const w of missing()) for (const id of wd[w.slug]?.inat ?? []) want.set(id, [...(want.get(id) ?? []), w]);
  let round = [...want.keys()];
  for (let depth = 0; depth < 2 && round.length; depth++) {
    const next = [];
    for (const part of chunks(round, 30)) {
      const j = await getJson(`${INAT}/taxa/${part.join(",")}`);
      for (const t of j?.results ?? []) {
        for (const w of want.get(t.id) ?? []) {
          if (faces[w.slug]) continue;
          // a name iNaturalist has retired points at the species it now files it under
          if (t.is_active === false && t.current_synonymous_taxon_ids?.length) {
            for (const id of t.current_synonymous_taxon_ids) {
              want.set(id, [...(want.get(id) ?? []), { ...w, viaSynonym: true }]);
              next.push(id);
            }
            continue;
          }
          if (!w.viaSynonym && !same(t, w)) continue;
          const f = inatPhoto(t);
          if (f) faces[w.slug] = f;
        }
      }
      await sleep(1100);
    }
    round = [...new Set(next)];
    save();
  }
}
async function inatByName() {
  const todo = missing();
  let n = 0;
  for (const w of todo) {
    for (const name of [w.sci, w.also].filter(Boolean)) {
      const j = await getJson(`${INAT}/taxa?q=${encodeURIComponent(name)}&rank=species&per_page=5&is_active=true`);
      await sleep(1100);
      const res = j?.results ?? [];
      // the species under this name, or the one iNaturalist files this name under as a synonym
      const t = res.find((x) => x.name.toLowerCase() === name.toLowerCase()) ?? res.find((x) => (x.matched_term ?? "").toLowerCase() === name.toLowerCase());
      if (!t) continue;
      let f = inatPhoto(t);
      if (!f && t.default_photo) {
        // the photo shown first is all rights reserved: look further down for an open one
        const full = await getJson(`${INAT}/taxa/${t.id}`);
        await sleep(1100);
        f = full?.results?.[0] ? inatPhoto(full.results[0]) : null;
      }
      if (f) faces[w.slug] = f;
      break;
    }
    if (++n % 100 === 0) {
      save();
      console.log(`  searched ${n} of ${todo.length} by name`);
    }
  }
  save();
}

// ---- Wikimedia Commons: the image Wikidata gives, with author and licence from the file's own page
const strip = (s) => (s ?? "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/\s+/g, " ").trim();
const NOT_A_PICTURE = /\b(map|range|distribution|locator|verbreitung|karte|logo|stamp|skull|skeleton|egg|eggs|nest|track|footprint)\b/i;
async function commons() {
  const want = new Map(); // "File:Name" -> [slugs]
  for (const w of missing()) {
    const url = (wd[w.slug]?.img ?? []).find((u) => /\.(jpe?g|png|tiff?|webp)$/i.test(u) && !NOT_A_PICTURE.test(decodeURIComponent(u).replace(/[_.-]/g, " ")));
    if (!url) continue;
    const title = "File:" + decodeURIComponent(url.split("/Special:FilePath/")[1] ?? "").replace(/_/g, " ");
    want.set(title, [...(want.get(title) ?? []), w.slug]);
  }
  for (const part of chunks([...want.keys()], 40)) {
    const body = new URLSearchParams({ action: "query", format: "json", prop: "imageinfo", iiprop: "url|extmetadata|mime", iiurlwidth: "1280", titles: part.join("|") });
    const j = await getJson("https://commons.wikimedia.org/w/api.php", { method: "POST", body });
    const back = new Map((j?.query?.normalized ?? []).map((n) => [n.to, n.from]));
    for (const p of Object.values(j?.query?.pages ?? {})) {
      const ii = p.imageinfo?.[0];
      if (!ii || !/^image\/(jpeg|png|tiff|webp)$/.test(ii.mime ?? "")) continue;
      const lic = strip(ii.extmetadata?.LicenseShortName?.value);
      if (!lic || /fair use|copyrighted/i.test(lic)) continue;
      const img = ii.thumburl || ii.url;
      if (bad.has(img)) continue;
      const author = strip(ii.extmetadata?.Artist?.value).slice(0, 120) || "Unknown author";
      for (const slug of want.get(back.get(p.title) ?? p.title) ?? []) faces[slug] = { img, attribution: `${author}, ${lic}, Wikimedia Commons`, src: "commons", link: ii.descriptionurl };
    }
    await sleep(1100);
  }
  save();
}

// ---- GBIF: a picture attached to an occurrence record
const md5 = (s) => createHash("md5").update(s).digest("hex");
const LICENCE = [
  [/publicdomain\/zero|cc0/i, "CC0"],
  [/by-nc-sa/i, "CC BY-NC-SA"],
  [/by-nc-nd/i, null], // no derivatives: a cropped tile would be one
  [/by-nc/i, "CC BY-NC"],
  [/by-sa/i, "CC BY-SA"],
  [/by-nd/i, null],
  [/licenses\/by\b|cc[-_ ]by/i, "CC BY"],
  [/publicdomain/i, "Public domain"],
];
const licenceOf = (s) => {
  for (const [re, name] of LICENCE) if (re.test(s ?? "")) return name;
  return null;
};
async function gbif() {
  const todo = missing().filter((w) => w.gbif);
  let n = 0;
  for (const w of todo) {
    for (const basis of ["&basisOfRecord=HUMAN_OBSERVATION&basisOfRecord=MACHINE_OBSERVATION", ""]) {
      const j = await getJson(`https://api.gbif.org/v1/occurrence/search?taxonKey=${w.gbif}&mediaType=StillImage&limit=20${basis}`);
      await sleep(150);
      for (const o of j?.results ?? []) {
        const m = (o.media ?? []).find((x) => x.type === "StillImage" && x.identifier && licenceOf(x.license));
        if (!m) continue;
        const img = `https://api.gbif.org/v1/image/cache/1024x/occurrence/${o.key}/media/${md5(m.identifier)}`;
        if (bad.has(img)) continue;
        const who = strip(m.rightsHolder || m.creator || o.recordedBy || o.publisher || "").slice(0, 120) || "Unknown author";
        faces[w.slug] = { img, attribution: `${who}, ${licenceOf(m.license)}, GBIF occurrence ${o.key}`, src: "gbif", link: `https://www.gbif.org/occurrence/${o.key}`, ...(basis ? {} : o.basisOfRecord === "PRESERVED_SPECIMEN" || o.basisOfRecord === "FOSSIL_SPECIMEN" || o.basisOfRecord === "MATERIAL_SAMPLE" ? { specimen: true } : {}) };
        break;
      }
      if (faces[w.slug]) break;
    }
    if (++n % 200 === 0) {
      save();
      console.log(`  asked GBIF for ${n} of ${todo.length}`);
    }
  }
  save();
}

// ---- does every picture load?
// A picture is dropped only when its address answers that it is gone or serves something that is not a picture.
// A busy server (429, 5xx, no answer) says nothing about the picture, so it is kept and counted as unchecked.
async function check() {
  const all = Object.entries(faces);
  let dead = 0;
  let unsure = 0;
  let done = 0;
  // calls at a time, and the pause between calls, for each server
  const lanes = { default: [8, 0], "upload.wikimedia.org": [1, 1500], "api.gbif.org": [3, 0] };
  const queues = {};
  for (const e of all) (queues[new URL(e[1].img).host in lanes ? new URL(e[1].img).host : "default"] ??= []).push(e);
  const one = async ([slug, f], gap) => {
    let verdict = "unsure";
    for (let i = 0; i < 3 && verdict === "unsure"; i++) {
      try {
        const r = await fetch(f.img, { headers: { ...UA, Range: "bytes=0-2047" }, signal: AbortSignal.timeout(45000) });
        await r.arrayBuffer().catch(() => {});
        if (r.status === 200 || r.status === 206) verdict = /^image\//.test(r.headers.get("content-type") ?? "") ? "ok" : "dead";
        else if ([400, 403, 404, 410].includes(r.status)) verdict = "dead";
        else await sleep(r.status === 429 ? 30000 : 4000);
      } catch {
        await sleep(3000);
      }
    }
    if (gap) await sleep(gap);
    if (verdict === "unsure") unsure++;
    if (verdict === "dead") {
      dead++;
      bad.add(f.img);
      delete faces[slug];
      console.log("  does not load:", slug, f.img);
    }
    if (++done % 500 === 0) console.log(`  checked ${done} of ${all.length}`);
  };
  await Promise.all(
    Object.entries(queues).map(async ([host, q]) => {
      const [n, gap] = lanes[host] ?? lanes.default;
      let i = 0;
      await Promise.all(Array.from({ length: n }, async () => { while (i < q.length) await one(q[i++], gap); }));
    })
  );
  fs.writeFileSync(`${CACHE}/dead.json`, JSON.stringify([...bad]));
  save();
  console.log(`checked ${all.length} pictures: ${dead} did not load and were dropped, ${unsure} could not be checked (server busy)`);
  return dead;
}

const step = async (name, fn) => {
  const before = missing().length;
  if (!before) return;
  await fn();
  console.log(`${name}: ${before - missing().length} found, ${missing().length} still without`);
};
for (let pass = 0; pass < (CHECK ? 3 : 1); pass++) {
  await step("Wikidata links", askWikidata);
  await step("iNaturalist by taxon", inatByIds);
  if (!NO_SEARCH) await step("iNaturalist by name", inatByName);
  await step("Wikimedia Commons", commons);
  await step("GBIF", gbif);
  if (!CHECK || !(await check())) break; // a picture that did not load was dropped: go round again for another
}
save();
const left = missing();
fs.writeFileSync(`${CACHE}/without.json`, JSON.stringify(left.map((w) => w.slug)));
const by = {};
for (const f of Object.values(faces)) by[f.src ?? "inaturalist"] = (by[f.src ?? "inaturalist"] ?? 0) + 1;
console.log(`${Object.keys(faces).length} pictures in all`, by, `; ${left.length} species without one`);
