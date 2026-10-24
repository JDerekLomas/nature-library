// Validate and merge data/apothecary/remedies/*.json → data/apothecary.built.json
// Usage: node scripts/build-apothecary.mjs [--check file.json]   (--check validates one file without writing)
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const DIR = path.join(ROOT, "data/apothecary/remedies");
const conditions = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, "data/apothecary/conditions.json"), "utf8")).map((c) => c.id));
const codex = JSON.parse(fs.readFileSync(path.join(ROOT, "data/codex.built.json"), "utf8"));
const codexBySlug = new Map(codex.map((e) => [e.slug, e]));
const codexSlugs = new Set(codexBySlug.keys());
const PHOTOS = path.join(ROOT, "data/apothecary/photos.json");
const photos = fs.existsSync(PHOTOS) ? JSON.parse(fs.readFileSync(PHOTOS, "utf8")) : {};
// a photo for every remedy: the codex sheet's own, else the iNaturalist default photo found by enrich-apothecary.mjs
function pictureOf(slug) {
  const e = codexBySlug.get(slug);
  const p = e?.photos?.[0];
  if (p) return { img: p.medium ?? p.url, imgCredit: p.attribution, inatId: e.inatId };
  const x = photos[slug];
  return x?.img ? { img: x.img, imgCredit: x.attribution, inatId: x.inatId } : { inatId: x?.inatId };
}

const SYSTEMS = new Set(["nervous", "digestive", "respiratory", "cardiovascular", "skin", "musculoskeletal", "immune", "urinary", "reproductive", "endocrine", "liver", "mouth-throat", "eyes-ears", "mind", "whole-body"]);
const EVIDENCE = new Set(["strong", "moderate", "limited", "traditional", "against"]);
const OVERALL = new Set(["strong", "moderate", "limited", "traditional"]);
const RATING = new Set(["generally safe", "caution", "significant risk", "toxic"]);
const PREG = new Set(["likely safe", "insufficient data", "avoid", "contraindicated"]);
const SEVERITY = new Set(["minor", "moderate", "major"]);

function check(r, file) {
  const errs = [];
  const need = (k) => r[k] == null && errs.push(`missing ${k}`);
  ["slug", "scientific", "common", "family", "kingdom", "partsUsed", "summary", "systems", "uses", "evidence", "safety", "sources"].forEach(need);
  if (r.slug && r.scientific && r.slug !== r.scientific.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")) errs.push(`slug ${r.slug} does not match ${r.scientific}`);
  (r.systems ?? []).forEach((s) => SYSTEMS.has(s) || errs.push(`unknown system ${s}`));
  if (r.evidence && !OVERALL.has(r.evidence)) errs.push(`bad evidence ${r.evidence}`);
  const nSrc = r.sources?.length ?? 0;
  if (!nSrc) errs.push("no sources");
  (r.sources ?? []).forEach((s, i) => (!s.title || !/^https?:\/\//.test(s.url ?? "")) && errs.push(`source ${i} needs title and url`));
  (r.uses ?? []).forEach((u, i) => {
    if (!conditions.has(u.condition)) errs.push(`use ${i}: unknown condition ${u.condition}`);
    if (!EVIDENCE.has(u.evidence)) errs.push(`use ${i}: bad evidence ${u.evidence}`);
    if (!u.summary) errs.push(`use ${i}: no summary`);
    (u.sources ?? []).forEach((k) => (k < 0 || k >= nSrc) && errs.push(`use ${i}: source index ${k} out of range`));
  });
  (r.preparations ?? []).forEach((p, i) => (p.for ?? []).forEach((c) => conditions.has(c) || errs.push(`prep ${i}: unknown condition ${c}`)));
  const s = r.safety ?? {};
  if (!RATING.has(s.rating)) errs.push(`bad safety.rating ${s.rating}`);
  if (s.pregnancy && !PREG.has(s.pregnancy)) errs.push(`bad pregnancy ${s.pregnancy}`);
  if (s.breastfeeding && !PREG.has(s.breastfeeding)) errs.push(`bad breastfeeding ${s.breastfeeding}`);
  (s.interactions ?? []).forEach((x, i) => (!x.with || !x.effect || !SEVERITY.has(x.severity)) && errs.push(`interaction ${i} needs with/effect/severity`));
  return errs.map((e) => `${path.basename(file)} · ${r.slug ?? "?"}: ${e}`);
}

const args = process.argv.slice(2);
const files = args[0] === "--check" ? [path.resolve(args[1])] : fs.readdirSync(DIR).filter((f) => f.endsWith(".json")).map((f) => path.join(DIR, f));

const all = new Map();
const problems = [];
for (const f of files) {
  let list;
  try {
    list = JSON.parse(fs.readFileSync(f, "utf8"));
  } catch (e) {
    problems.push(`${path.basename(f)}: invalid JSON (${e.message})`);
    continue;
  }
  for (const r of list) {
    problems.push(...check(r, f));
    if (all.has(r.slug) && !path.basename(f).startsWith("_")) problems.push(`${path.basename(f)} · ${r.slug}: duplicate (also in ${all.get(r.slug).file})`);
    if (!all.has(r.slug) || path.basename(all.get(r.slug).file).startsWith("_")) all.set(r.slug, { ...r, file: f });
  }
}

if (problems.length) {
  console.error(problems.join("\n"));
  console.error(`\n${problems.length} problem(s)`);
  if (args[0] === "--check" || process.env.STRICT) process.exit(1);
}
if (args[0] === "--check") {
  console.log("ok");
  process.exit(0);
}

const out = [...all.values()]
  .map(({ file, ...r }) => ({ ...r, inCodex: codexSlugs.has(r.slug), ...pictureOf(r.slug) }))
  .sort((a, b) => a.common.localeCompare(b.common));
fs.writeFileSync(path.join(ROOT, "data/apothecary.built.json"), JSON.stringify(out));
console.log(`${out.length} remedies → data/apothecary.built.json (${out.filter((r) => r.inCodex).length} with codex sheets)`);
