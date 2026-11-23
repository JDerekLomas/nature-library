// Validate data/school/grades/*.json and merge them with the framework and methods → data/school.built.json
// Usage: node scripts/build-school.mjs [--check file.json]   (--check validates one grade file without writing)
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const DIR = path.join(ROOT, "data/school");
const read = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const framework = read(path.join(DIR, "framework.json"));
const methods = read(path.join(DIR, "methods.json"));
const methodIds = new Set(methods.map((m) => m.id));
const gradeIds = framework.grades.map((g) => g.id);
const strands = new Set(framework.strands.map((s) => s.id));
const slugs = new Set(read(path.join(ROOT, "data/codex.built.json")).map((e) => e.slug));
const shelves = new Set([...fs.readFileSync(path.join(ROOT, "src/lib/shelves.ts"), "utf8").matchAll(/\{ id: "([a-z-]+)"/g)].map((m) => m[1]));
const NEAR = new Set(["birds", "mammals", "reptiles", "amphibians", "fishes", "insects", "minibeasts", "butterflies", "dragonflies", "arachnids", "molluscs", "plants", "trees", "fungi"]);
const ROOMS = new Set(["/atlas", "/wheel", "/bestiary", "/aviary", "/aquarium", "/herbarium", "/apothecary", "/shelves", "/grow", "/identify", "/catalogue", "/plates", "/herball", "/checklists", "/search", "/school/toolkit", "/me/journal", "/me/birding/outing", "/me/garden", "/me/map", "/me/collection"]);
const NGSS = /^(K|[1-5]|MS|HS)-(LS|ESS|PS|ETS)\d-\d+$/;
// wording that ties a lesson to one hemisphere or calendar. Month names count only when capitalised ("March", not
// "march past"); "fall" and "spring" only where they are plainly the season.
const PLACED = /\b(summer|autumn|winter|(?:in|this|last|next|every|each|early|late|during) (?:the )?(?:spring|fall)|springtime|January|February|March|April|June|July|August|September|October|November|December|(?:in|by|until|from) May)\b/g;

const okHref = (h) => {
  if (ROOMS.has(h.split("#")[0])) return true;
  let m = h.match(/^\/shelves\/([a-z-]+)$/);
  if (m) return shelves.has(m[1]);
  m = h.match(/^\/species\/([a-z0-9-]+)$/);
  return !!m && slugs.has(m[1]);
};

function checkGrade(g, file) {
  const errs = [];
  const warns = [];
  const e = (m) => errs.push(m);
  if (!gradeIds.includes(g.id)) e(`unknown grade id ${g.id}`);
  if (path.basename(file, ".json") !== g.id) e(`id ${g.id} does not match file name`);
  for (const k of ["overview", "outcomes", "routines", "units"]) if (g[k] == null) e(`missing ${k}`);
  if ((g.outcomes ?? []).length < 4 || (g.outcomes ?? []).length > 6) e("outcomes: 4 to 6");
  (g.routines ?? []).forEach((r) => methodIds.has(r.method) || e(`routine: unknown method ${r.method}`));
  if ((g.units ?? []).length !== 4) e(`units: need exactly 4, found ${(g.units ?? []).length}`);
  const seen = new Set();
  (g.units ?? []).forEach((u, ui) => {
    const where = `unit ${ui + 1}`;
    if (u.id !== `g${g.id}-u${ui + 1}`) e(`${where}: id should be g${g.id}-u${ui + 1}`);
    for (const k of ["title", "question", "weeks", "summary", "lessons"]) if (u[k] == null) e(`${where}: missing ${k}`);
    if ((u.lessons ?? []).length !== 3) e(`${where}: need exactly 3 lessons`);
    if ((u.lessons ?? []).filter((l) => l.setting !== "indoors").length < 2) e(`${where}: at least two lessons must go outside`);
    (u.lessons ?? []).forEach((l, li) => {
      const at = `${where} lesson ${li + 1} (${l.slug})`;
      if (!new RegExp(`^g${g.id}-u${ui + 1}-l${li + 1}-[a-z0-9]+(-[a-z0-9]+){0,3}$`).test(l.slug ?? "")) e(`${at}: slug should look like g${g.id}-u${ui + 1}-l${li + 1}-short-name`);
      if (seen.has(l.slug)) e(`${at}: duplicate slug`);
      seen.add(l.slug);
      for (const k of ["title", "minutes", "setting", "when", "strand", "objective", "vocabulary", "materials", "steps", "method", "near", "library", "record", "check", "adapt", "safety", "standards"]) if (l[k] == null) e(`${at}: missing ${k}`);
      if (!["outdoors", "indoors", "both"].includes(l.setting)) e(`${at}: bad setting ${l.setting}`);
      if (!strands.has(l.strand)) e(`${at}: unknown strand ${l.strand}`);
      if (!methodIds.has(l.method)) e(`${at}: unknown method ${l.method}`);
      (l.near ?? []).forEach((n) => NEAR.has(n) || e(`${at}: unknown near group ${n}`));
      if ((l.near ?? []).length > 2) e(`${at}: at most two near groups`);
      const steps = l.steps ?? [];
      if (steps.length < 4 || steps.length > 6) e(`${at}: 4 to 6 steps`);
      steps.forEach((s, si) => (!s.title || !s.text || typeof s.minutes !== "number") && e(`${at}: step ${si + 1} needs title, minutes and text`));
      const total = steps.reduce((n, s) => n + (s.minutes || 0), 0);
      if (typeof l.minutes === "number" && Math.abs(total - l.minutes) > 5) e(`${at}: steps add up to ${total} minutes, lesson says ${l.minutes}`);
      const lib = l.library ?? [];
      if (lib.length < 1 || lib.length > 3) e(`${at}: 1 to 3 library links`);
      lib.forEach((x) => {
        if (!x.href || !x.label || !x.why) e(`${at}: library link needs href, label and why`);
        else if (!okHref(x.href)) e(`${at}: library link ${x.href} does not exist`);
      });
      if ((l.check ?? []).length < 2 || (l.check ?? []).length > 3) e(`${at}: 2 to 3 checks`);
      if ((l.vocabulary ?? []).length < 2 || (l.vocabulary ?? []).length > 6) e(`${at}: 2 to 6 vocabulary words`);
      (l.standards?.ngss ?? []).forEach((c) => NGSS.test(c) || e(`${at}: ${c} is not shaped like an NGSS code`));
      const text = JSON.stringify(l);
      const placed = [...new Set((text.match(PLACED) ?? []).map((w) => w.toLowerCase()))];
      if (placed.length) warns.push(`${at}: mentions "${placed.join('", "')}" — lessons must work in any hemisphere`);
      if (/\b(taste|tasting|eat it|nibble)\b/i.test(text) && !/not? (be )?(taste|eat)|nothing (is|goes)|never/i.test(text)) warns.push(`${at}: mentions tasting — check it is a prohibition`);
      if (/!/.test(text)) warns.push(`${at}: exclamation mark`);
    });
  });
  return { errs, warns };
}

const i = process.argv.indexOf("--check");
if (i > 0) {
  const f = path.resolve(process.argv[i + 1]);
  const { errs, warns } = checkGrade(read(f), f);
  warns.forEach((w) => console.log("warning:", w));
  errs.forEach((x) => console.log("ERROR:", x));
  console.log(errs.length ? `${errs.length} error(s)` : "ok");
  process.exit(errs.length ? 1 : 0);
}

const grades = [];
let bad = 0;
for (const meta of framework.grades) {
  const f = path.join(DIR, "grades", `${meta.id}.json`);
  if (!fs.existsSync(f)) {
    console.log(`(no file yet for ${meta.label})`);
    continue;
  }
  const g = read(f);
  const { errs, warns } = checkGrade(g, f);
  warns.forEach((w) => console.log(`warning: ${meta.label}: ${w}`));
  errs.forEach((x) => console.log(`ERROR: ${meta.label}: ${x}`));
  bad += errs.length;
  grades.push({ ...meta, band: framework.bands.find((b) => b.grades.includes(meta.id)).id, ...g });
}
if (bad) {
  console.log(`${bad} error(s); nothing written`);
  process.exit(1);
}
const all = grades.flatMap((g) => g.units.flatMap((u) => u.lessons.map((l) => l.slug)));
if (new Set(all).size !== all.length) {
  console.log("duplicate lesson slugs across grades");
  process.exit(1);
}
fs.writeFileSync(path.join(ROOT, "data/school.built.json"), JSON.stringify({ strands: framework.strands, bands: framework.bands, methods, grades }));
console.log(`${grades.length} grades, ${all.length} lessons, ${methods.length} methods → data/school.built.json`);
