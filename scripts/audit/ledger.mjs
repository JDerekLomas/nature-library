// The fact-check ledger: which records have been checked, by which pass, and what changed.
//   node scripts/audit/ledger.mjs status
//   node scripts/audit/ledger.mjs next --kind codex --n 16 [--file data/codex/fungi.json] [--top] [--count 3]
//   node scripts/audit/ledger.mjs apply <batch> [--dry]
// A record counts as verified only while its text is the text that was checked: the ledger stores a
// fingerprint of each record, and any later edit puts the record back in the queue.
//
// Files, all under data/factcheck/:
//   ledger.json                       one line of history per record
//   audit/packets/<batch>.json        what a researcher is handed (the records, their flags, earlier corrections)
//   audit/batches/<batch>.findings.json   the researcher's findings and proposed changes
//   audit/batches/<batch>.verify.json     the second researcher's verdict on each proposed change
//   naturalist-*.md                   the published log of applied changes (read by /about/corrections)
import fs from "node:fs";
import { P, AUDIT, readJSON, writeJSON, loadRecords, hash, today, slugify, getAt, setAt, deleteAt, parsePath } from "./lib.mjs";

const LEDGER = P("data/factcheck/ledger.json");
const APPLIED = `${AUDIT}/applied.json`;
const [cmd, ...rest] = process.argv.slice(2);
const opt = (k, d) => { const i = rest.indexOf(`--${k}`); return i < 0 ? d : rest[i + 1]; };
const has = (k) => rest.includes(`--${k}`);

const names = readJSON(`${AUDIT}/names.json`, {});
const sources = readJSON(`${AUDIT}/sources.json`, {});
const consistency = readJSON(`${AUDIT}/consistency.json`, {});
const records = loadRecords();
const ledger = readJSON(LEDGER, { records: {} });

function mechanical(id) {
  const out = [];
  for (const f of names[id]?.flags || []) out.push({ from: "names", ...f });
  for (const f of consistency[id] || []) out.push({ from: "consistency", ...f });
  for (const s of sources[id] || [])
    if (!["ok", "opens"].includes(s.status))
      out.push({ from: "sources", level: ["mismatch", "missing", "ambiguous"].includes(s.status) ? "high" : s.status === "ok-loose" ? "low" : "info", what: `sources[${s.i}] ${s.status}`, note: [`cited as: ${s.cited}`, s.found && `registered as: ${s.found}`, s.note, s.url].filter(Boolean).join(" | ") });
  return out;
}

function risk(r) {
  const e = r.entry;
  let n = 0;
  if (r.kind === "codex") {
    const sh = new Set(e.shelves || []);
    if (sh.has("deadly") || sh.has("toxic") || sh.has("venomous") || ["toxic", "deadly", "edible-with-care"].includes(e.edibility)) n += 3;
    if (sh.has("edible") || sh.has("medicinal") || sh.has("psychoactive")) n += 2;
  } else if (r.kind === "remedy") {
    const s = e.safety || {};
    n += { toxic: 4, "significant risk": 4, caution: 2 }[s.rating] || 0;
    if ((e.preparations || []).some((p) => p.amount)) n += 2;
    if ((s.interactions || []).length) n += 1;
  } else if (r.kind === "condition") n += 4;
  for (const f of mechanical(r.id)) n += f.level === "high" ? 2 : f.level === "medium" ? 1 : 0;
  return n;
}

function sync() {
  const live = new Set();
  for (const r of records) {
    live.add(r.id);
    const h = hash(r.entry);
    const L = (ledger.records[r.id] ??= { checks: [] });
    L.kind = r.kind;
    L.file = r.file;
    L.hash = h;
    L.risk = risk(r);
    const last = L.checks.filter((c) => c.pass === "research").at(-1);
    L.state = L.assigned ? "assigned" : L.carry?.length ? "unchecked" : !last ? "unchecked" : last.hashAfter === h ? (L.checks.some((c) => c.pass === "verify" && c.batch === last.batch) ? "verified" : "researched") : "stale";
  }
  for (const id of Object.keys(ledger.records)) if (!live.has(id)) ledger.records[id].state = "removed";
  ledger.updated = today();
  writeJSON(LEDGER, ledger);
}

function status() {
  sync();
  const rows = {};
  for (const L of Object.values(ledger.records)) {
    const k = (rows[L.kind] ??= { total: 0, verified: 0, researched: 0, assigned: 0, stale: 0, unchecked: 0, removed: 0 });
    k[L.state]++;
    if (L.state !== "removed") k.total++;
  }
  console.table(rows);
  const applied = readJSON(APPLIED, []);
  console.log(`${applied.length} changes applied so far in ${new Set(applied.map((a) => a.id)).size} records`);
}

// the earlier logs, so a researcher sees what was already corrected or left open for a species
// the conditions' Spanish lives in two flat files keyed by id
const COND_ES = { name: "data/apothecary/conditions.es.json", redFlags: "data/apothecary/conditions.redflags.es.json" };
const condEs = { name: readJSON(P(COND_ES.name), {}), redFlags: readJSON(P(COND_ES.redFlags), {}) };
const saveFlat = (file, obj) => fs.writeFileSync(P(file), "{\n" + Object.entries(obj).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(",\n") + "\n}" + (fs.readFileSync(P(file), "utf8").endsWith("\n") ? "\n" : ""));

const oldLogs = fs.readdirSync(P("data/factcheck")).filter((f) => f.endsWith(".md") && !f.startsWith("naturalist-"))
  .flatMap((f) => fs.readFileSync(P("data/factcheck", f), "utf8").split("\n").map((line) => ({ f, line })));
const earlier = (e) => oldLogs.filter(({ line }) => line.length > 20 && [e.scientific, e.slug, e.common].some((n) => n && n.length > 5 && line.toLowerCase().includes(n.toLowerCase())))
  .slice(0, 12).map(({ f, line }) => `${f}: ${line.trim().slice(0, 600)}`);

// other records that state the same facts: the same species elsewhere in the library, and its closest relatives
function related(r) {
  if (r.kind !== "codex" && r.kind !== "remedy") return undefined;
  const e = r.entry;
  const genus = e.scientific.split(" ")[0];
  const same = records.filter((o) => o !== r && (o.kind === "codex" || o.kind === "remedy") && o.entry.scientific === e.scientific).map((o) => o.id);
  const sameGenus = records.filter((o) => o !== r && (o.kind === "codex" || o.kind === "remedy") && o.entry.scientific !== e.scientific && o.entry.scientific.split(" ")[0] === genus).map((o) => o.id);
  const sameFamily = records.filter((o) => o.kind === r.kind && o !== r && o.entry.family === e.family && o.entry.scientific.split(" ")[0] !== genus).map((o) => o.id);
  return { sameSpecies: same, sameGenus, sameFamily: sameFamily.slice(0, 40) };
}

function next() {
  sync();
  const kind = opt("kind", "codex");
  const n = Number(opt("n", 18));
  const count = Number(opt("count", 1));
  const only = opt("file");
  const es = new Map();
  if (kind === "codex") for (const f of fs.readdirSync(P("data/codex-es")).filter((x) => x.endsWith(".json"))) for (const s of readJSON(P("data/codex-es", f))) es.set(s.scientific, s);
  const codexBy = new Map(records.filter((r) => r.kind === "codex").map((r) => [slugify(r.entry.scientific), r.entry]));
  const made = [];
  for (let b = 0; b < count; b++) {
    const open = records.filter((r) => r.kind === kind && ["unchecked", "stale"].includes(ledger.records[r.id].state) && (!only || r.file === only));
    if (!open.length) break;
    // work one file at a time, the riskiest file first, so a batch stays on one subject
    const weight = {};
    for (const r of open) weight[r.file] = (weight[r.file] || 0) + 1 + ledger.records[r.id].risk;
    let file = Object.entries(weight).sort((a, b) => b[1] - a[1])[0][0];
    let pick = open.filter((r) => r.file === file).slice(0, n);
    // --top: the riskiest records wherever they are filed
    if (has("top")) { pick = [...open].sort((a, b) => ledger.records[b.id].risk - ledger.records[a.id].risk).slice(0, n); file = "the highest-risk records across files"; }
    const seq = (ledger.seq = (ledger.seq || 0) + 1);
    const batch = `${kind}-${String(seq).padStart(3, "0")}`;
    writeJSON(`${AUDIT}/packets/${batch}.json`, {
      batch, kind, created: today(), source: file,
      findingsFile: `data/factcheck/audit/batches/${batch}.findings.json`,
      records: pick.map((r) => ({
        id: r.id, fingerprint: ledger.records[r.id].hash, risk: ledger.records[r.id].risk,
        mechanicalFlags: mechanical(r.id),
        earlierLogLines: r.kind === "codex" || r.kind === "remedy" ? earlier(r.entry) : [],
        ...(ledger.records[r.id].carry?.length ? { carriedOverFromEarlierCheck: ledger.records[r.id].carry } : {}),
        relatedRecords: related(r),
        ...(r.kind === "remedy" && codexBy.get(r.entry.slug) ? { codexSheetSays: (({ edibility, edibilityNote, medicinal, family, iucn }) => ({ edibility, edibilityNote, medicinal, family, iucn }))(codexBy.get(r.entry.slug)) } : {}),
        ...(r.kind === "remedy" ? { sourcesAsRegistered: (sources[r.id] || []).map((x) => ({ i: x.i, check: x.status, registeredAs: x.found, note: x.note })) } : {}),
        entry: r.entry,
        ...(r.kind === "codex" && es.get(r.entry.scientific) ? { spanish: es.get(r.entry.scientific) } : {}),
        ...(r.kind === "condition" ? { spanish: { name: condEs.name[r.entry.id], redFlags: condEs.redFlags[r.entry.id] } } : {}),
      })),
    });
    for (const r of pick) { ledger.records[r.id].assigned = batch; ledger.records[r.id].state = "assigned"; }
    made.push(`${batch}  ${pick.length} records from ${file}  →  data/factcheck/audit/packets/${batch}.json`);
  }
  writeJSON(LEDGER, ledger);
  console.log(made.join("\n") || "nothing left to assign");
}

// ---------- applying a checked batch ----------
const norm = (v) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : JSON.stringify(v));
const TRANSLATED = /^(common|summary|nativeRange|biomes|abilities|edibleParts|edibilityNote|lore|funFact|medicinal\.(uses|cautions)|fruit|seed|grow\.(?!zones)|animal)/;

function saveLike(file, json) {
  const before = fs.readFileSync(P(file), "utf8");
  const old = JSON.parse(before);
  const style = [0, 1, 2].find((i) => { const t = JSON.stringify(old, null, i || undefined); return t === before || t + "\n" === before; }) ?? 1;
  const nl = before.endsWith("\n") ? "\n" : "";
  fs.writeFileSync(P(file), JSON.stringify(json, null, style || undefined) + nl);
}

function locate(doc, r) {
  if (r.kind === "codex") return doc.find((e) => slugify(e.scientific) === r.id.slice(6));
  if (r.kind === "remedy") return doc.find((e) => e.slug === r.id.slice(7));
  if (r.kind === "condition") return doc.find((e) => e.id === r.id.slice(10));
  if (r.kind === "method") return (Array.isArray(doc) ? doc : doc.methods).find((e) => (e.id || e.slug) === r.id.slice(7));
  if (r.kind === "lesson") for (const u of doc.units || []) for (const l of u.lessons || []) if (l.slug === r.id.slice(7)) return l;
}

function apply() {
  const batch = rest[0];
  const dry = has("dry");
  const F = readJSON(`${AUDIT}/batches/${batch}.findings.json`);
  const V = readJSON(`${AUDIT}/batches/${batch}.verify.json`);
  if (!F) throw new Error(`no findings for ${batch}`);
  if (!V) throw new Error(`no verification for ${batch}: a batch is applied only after the second check`);
  const verdicts = new Map((V.changes || []).map((c) => [`${c.id}#${c.n}`, c]));
  const byId = new Map(records.map((r) => [r.id, r]));
  const docs = new Map();
  const doc = (file) => docs.get(file) ?? docs.set(file, readJSON(P(file))).get(file);
  const applied = readJSON(APPLIED, []);
  const report = { applied: 0, rejected: 0, conflicts: [], editor: [], removals: [], spanishStale: [], unverified: 0, notReached: 0, requeued: [], spotChecks: (V.spotChecks || []).length, spotChecksFailed: (V.spotChecks || []).filter((x) => x.result === "fails").length, spotChecksUnconfirmed: (V.spotChecks || []).filter((x) => x.result === "unconfirmed").length };
  const missed = new Map();
  for (const m of V.missed || []) missed.set(m.id, [...(missed.get(m.id) || []), m]);

  for (const rec of F.records || []) {
    const r = byId.get(rec.id);
    if (!r) { report.conflicts.push(`${rec.id}: no such record`); continue; }
    const L = ledger.records[rec.id];
    if (rec.fingerprint && rec.fingerprint !== hash(r.entry)) { report.conflicts.push(`${rec.id}: the record changed after it was handed out; not applied, back in the queue`); delete L.assigned; continue; }
    if (rec.verdict === "not-reached") { report.notReached++; delete L.assigned; continue; }
    const entry = locate(doc(r.file), r);
    const esFile = r.kind === "codex" ? r.file.replace("data/codex/", "data/codex-es/") : null;
    const esEntry = esFile && fs.existsSync(P(esFile)) ? doc(esFile).find((s) => s.scientific === r.entry.scientific) : null;
    const label = r.kind === "codex" ? `${entry.common} (${r.id.slice(6)})` : r.kind === "remedy" ? `${entry.scientific} (Apothecary)` : `${entry.title || entry.name || r.id} (${r.kind})`;
    if (rec.verdict === "remove") report.removals.push(`${rec.id}: ${rec.notes || ""}`);

    const todo = (rec.changes || []).map((c, n) => ({ ...c, n, v: verdicts.get(`${rec.id}#${n}`) }));
    // sets first, then appends, then deletions from the highest index down, so positions stay true
    const rank = (c) => ((c.op || "set") === "set" ? 0 : c.op === "append" ? 1 : 2);
    todo.sort((a, b) => rank(a) - rank(b) || (rank(a) === 2 ? b.path.localeCompare(a.path, undefined, { numeric: true }) : 0));
    // A use may point at a source that an append in the same record adds. If the second check rejects one of
    // those appends, the later ones land one place lower: renumber the pointers so none goes to the wrong source.
    const renumber = new Map();
    if (r.kind === "remedy") {
      const base = (entry.sources || []).length;
      const accepted = (c) => c.v && ["confirmed", "amended"].includes(c.v.verdict);
      let planned = 0, actual = 0;
      for (const c of [...todo].sort((a, b) => a.n - b.n)) {
        if (c.op !== "append" || !/^sources(\[\+\])?$/.test(c.path)) continue;
        renumber.set(base + planned, accepted(c) ? base + actual : null);
        planned++;
        if (accepted(c)) actual++;
      }
    }
    const fixPointers = (value, where) => {
      const fix = (list) => list.flatMap((x) => {
        if (!renumber.has(x)) return [x];
        if (renumber.get(x) === null) { report.conflicts.push(`${rec.id} ${where}: pointed at an added source that the second check rejected; that pointer was dropped`); return []; }
        return [renumber.get(x)];
      });
      if (Array.isArray(value) && value.every(Number.isInteger)) return fix(value);
      if (value && typeof value === "object" && Array.isArray(value.sources) && value.sources.every(Number.isInteger)) return { ...value, sources: fix(value.sources) };
      return value;
    };
    let changed = 0;
    for (const c of todo) {
      const op = c.op || "set";
      if (!c.v || c.v.verdict === "rejected") { report.rejected++; continue; }
      if (!["confirmed", "amended"].includes(c.v.verdict)) { report.conflicts.push(`${rec.id} ${c.path}: unknown verdict "${c.v.verdict}"`); continue; }
      if (/^(slug|scientific)$/.test(c.path)) { report.editor.push(`${rec.id}: rename ${c.was} → ${c.v.now ?? c.now} (${(c.sources || []).join(" ")}) — renames touch links, saved items and the Spanish sheet, so they are made by hand`); continue; }
      let now = c.v.verdict === "amended" && c.v.now !== undefined ? c.v.now : c.now;
      if (renumber.size && /^uses(\[|$)/.test(c.path)) now = fixPointers(now, c.path);
      const nowEs = c.v.verdict === "amended" && c.v.nowEs !== undefined ? c.v.nowEs : c.nowEs;
      if (c.path.startsWith("es:") && r.kind === "condition") {
        const p = c.path.slice(3);
        const cur2 = COND_ES[p] ? readJSON(P(COND_ES[p]), {}) : null;
        if (!cur2 || norm(cur2[entry.id]) !== norm(c.was)) { report.conflicts.push(`${rec.id} ${c.path}: the Spanish text there is not what the finding quotes`); continue; }
        cur2[entry.id] = now; if (!dry) saveFlat(COND_ES[p], cur2);
        changed++; report.applied++;
        applied.push({ id: rec.id, kind: r.kind, label, batch, date: today(), op, path: `${p} (Spanish)`, was: c.was, now, reason: c.v.reason || c.reason || "", severity: c.severity || "factual", sources: [...new Set([...(c.sources || []), ...(c.v.sources || [])])] });
        continue;
      }
      if (c.path.startsWith("es:")) {
        const p = c.path.slice(3);
        if (!esEntry || norm(getAt(esEntry, p)) !== norm(c.was)) { report.conflicts.push(`${rec.id} ${c.path}: the Spanish text there is not what the finding quotes`); continue; }
        setAt(esEntry, p, now);
        changed++; report.applied++;
        applied.push({ id: rec.id, kind: r.kind, label, batch, date: today(), op, path: `${p} (Spanish)`, was: c.was, now, reason: c.reason || "", severity: c.severity || "factual", sources: [...new Set([...(c.sources || []), ...(c.v.sources || [])])] });
        continue;
      }
      const cur = op === "append" ? undefined : getAt(entry, c.path);
      if (op !== "append" && norm(cur) !== norm(c.was)) { report.conflicts.push(`${rec.id} ${c.path}: the text there is not what the finding quotes`); continue; }
      if (op === "set" && (now === undefined || now === null)) { report.conflicts.push(`${rec.id} ${c.path}: no new value given`); continue; }
      if (op === "set") setAt(entry, c.path, now);
      else if (op === "append") setAt(entry, c.path.endsWith("[+]") ? c.path : `${c.path}[+]`, now);
      else {
        deleteAt(entry, c.path);
        const m = r.kind === "remedy" && c.path.match(/^sources\[(\d+)\]$/);
        if (m) for (const u of entry.uses || []) if (u.sources) u.sources = u.sources.filter((x) => x !== Number(m[1])).map((x) => (x > Number(m[1]) ? x - 1 : x));
      }
      if (r.kind === "condition" && COND_ES[c.path] && op === "set") {
        const cur2 = readJSON(P(COND_ES[c.path]), {});
        if (nowEs !== undefined && nowEs !== null) { cur2[entry.id] = nowEs; if (!dry) saveFlat(COND_ES[c.path], cur2); }
        else if (cur2[entry.id] !== undefined) report.spanishStale.push(`${rec.id} ${c.path}`);
      }
      if (esEntry && TRANSLATED.test(c.path)) {
        if (op === "delete") { if (getAt(esEntry, c.path) !== undefined) deleteAt(esEntry, c.path); }
        else if (nowEs !== undefined && nowEs !== null) setAt(esEntry, op === "append" && !c.path.endsWith("[+]") ? `${c.path}[+]` : c.path, nowEs);
        else report.spanishStale.push(`${rec.id} ${c.path}`);
      }
      changed++;
      report.applied++;
      applied.push({ id: rec.id, kind: r.kind, label, batch, date: today(), op, path: c.path, was: c.was ?? null, now: now ?? null, reason: c.v.reason || c.reason || "", severity: c.severity || "factual", sources: [...new Set([...(c.sources || []), ...(c.v.sources || [])])] });
    }
    if (r.kind === "remedy" && rec.verdict !== "needs-editor") entry.checked = today();
    report.unverified += (rec.unverified || []).length;
    const check = { batch, date: today(), verdict: rec.verdict, claims: rec.claimsChecked, sourced: rec.sourcedChecks, proposed: (rec.changes || []).length, applied: changed, unverified: (rec.unverified || []).length, hashAfter: hash(entry) };
    if (!dry) {
      L.checks.push({ pass: "research", ...check }, { pass: "verify", batch, date: today(), by: V.verifier || "second check" });
      delete L.assigned;
      // a record in which the second check found something the first missed is not finished
      const carry = [...(missed.get(rec.id) || []), ...(rec.verdict === "needs-source" ? (rec.tierAOpen || []).map((t) => ({ id: rec.id, problem: `Tier A statement the first researcher could not confirm: ${t}` })) : [])];
      if (carry.length) { L.carry = carry; report.requeued.push(rec.id); }
      else delete L.carry;
    }
  }
  console.log(report);
  if (dry) return console.log("(dry run: nothing written)");
  for (const [file, json] of docs) saveLike(file, json);
  writeJSON(APPLIED, applied);
  writeJSON(`${AUDIT}/batches/${batch}.applied.json`, report);
  writeJSON(LEDGER, ledger);
  writeLogs(applied);
  console.log("written. Rebuild with: npm run data  &&  node scripts/build-apothecary.mjs  &&  node scripts/build-school.mjs");
}

// the public log, in the form src/lib/corrections.ts reads: "- Species — field — was → now — sources"
function writeLogs(applied) {
  const openItems = [];
  const counts = {};
  for (const f of fs.existsSync(`${AUDIT}/batches`) ? fs.readdirSync(`${AUDIT}/batches`).filter((x) => x.endsWith(".findings.json")) : []) {
    const F = readJSON(`${AUDIT}/batches/${f}`);
    if (!fs.existsSync(`${AUDIT}/batches/${F.batch}.applied.json`)) continue;
    const kind = F.batch.split("-")[0];
    const c = (counts[kind] ??= { records: 0, claims: 0, sourced: 0 });
    for (const r of F.records || []) {
      c.records++;
      c.claims += r.claimsChecked || 0;
      c.sourced += r.sourcedChecks || 0;
      for (const u of r.unverified || []) openItems.push({ kind, text: `${r.id.split(":")[1]}: ${u}` });
    }
  }
  const quote = (v) => (v === null ? "(nothing)" : typeof v === "string" ? `"${v}"` : JSON.stringify(v)).replace(/ — /g, " - ").replace(/→/g, "->").replace(/\n/g, " ");
  const groups = { codex: ["naturalist-codex.md", "the codex, re-examined claim by claim"], remedy: ["naturalist-apothecary.md", "the Apothecary, re-examined claim by claim"], condition: ["naturalist-apothecary-conditions.md", "the Apothecary's red-flag texts"], lesson: ["naturalist-school.md", "the School's lessons and methods"] };
  for (const [kind, [file, what]] of Object.entries(groups)) {
    const rows = applied.filter((a) => (kind === "lesson" ? ["lesson", "method"].includes(a.kind) : a.kind === kind));
    const c = kind === "lesson" ? { records: (counts.lesson?.records || 0) + (counts.method?.records || 0), claims: (counts.lesson?.claims || 0) + (counts.method?.claims || 0), sourced: (counts.lesson?.sourced || 0) + (counts.method?.sourced || 0) } : counts[kind];
    if (!c || !c.records) continue;
    const open = openItems.filter((o) => (kind === "lesson" ? ["lesson", "method"].includes(o.kind) : o.kind === kind));
    const text = [
      `# Fact-check log: ${what}`,
      "",
      `Entries checked: ${c.records}. Statements examined: ${c.claims}, of which ${c.sourced} were compared with a source opened for the purpose. Changes: ${rows.length} (in ${new Set(rows.map((r) => r.id)).size} entries).`,
      "",
      "Method: three passes. First, every scientific name, family and Red List category was compared by program with GBIF, iNaturalist and the IUCN checklist, every cited paper was looked up in PubMed, Europe PMC or Crossref to confirm it is the paper cited, and the library's statements were compared with one another. Second, a researcher read every statement in each entry and checked each against a source, always for statements where an error can hurt someone (edibility, poisons, doses, pregnancy, interactions), for figures, dates, records and quotations, and for anything that looked doubtful. Third, a second researcher, who saw only the proposed change and not the first researcher's reasoning, tried to refute each one from sources of their own; only changes that survived were made. Statements that could not be confirmed either way are listed under open items rather than left to stand as verified.",
      "",
      "## Changes",
      "",
      ...rows.map((a) => `- ${a.label} — ${a.path} — ${a.op === "append" ? `(not stated) → ${quote(a.now)}` : a.op === "delete" ? `${quote(a.was)} → removed${a.reason ? ` (${a.reason.replace(/ — /g, " - ").replace(/→/g, "->")})` : ""}` : `${quote(a.was)} → ${quote(a.now)}`} — ${a.sources.join(" ; ")}`),
      "",
      "## Open items",
      "",
      ...(open.length ? open.map((o) => `- ${o.text}`) : ["None."]),
      "",
    ].join("\n");
    fs.writeFileSync(P("data/factcheck", file), text);
  }
}

// what is out with researchers: every packet that has not been applied, and how far it has got
function openBatches() {
  const dir = `${AUDIT}/packets`;
  if (!fs.existsSync(dir)) return [];
  const ok = (f) => { try { JSON.parse(fs.readFileSync(f, "utf8")); return true; } catch { return false; } };
  return fs.readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5))
    .filter((b) => !fs.existsSync(`${AUDIT}/batches/${b}.applied.json`))
    .sort((a, b) => Number(a.split("-").pop()) - Number(b.split("-").pop()))
    .map((b) => ({ batch: b, kind: b.replace(/-\d+$/, ""), researched: ok(`${AUDIT}/batches/${b}.findings.json`), verified: ok(`${AUDIT}/batches/${b}.verify.json`) }));
}
function plan() { console.log(JSON.stringify(openBatches())); }
function release() {
  sync();
  for (const b of rest) {
    for (const L of Object.values(ledger.records)) if (L.assigned === b) delete L.assigned;
    for (const f of [`${AUDIT}/packets/${b}.json`]) if (fs.existsSync(f)) fs.rmSync(f);
    console.log(`released ${b}`);
  }
  writeJSON(LEDGER, ledger);
  sync();
}
async function applyReady() {
  const { execFileSync } = await import("node:child_process");
  const total = { batches: 0, applied: 0, rejected: 0, notReached: 0, spotChecks: 0, spotChecksFailed: 0, spotChecksUnconfirmed: 0, requeued: 0 };
  const attention = [];
  for (const b of openBatches().filter((x) => x.researched && x.verified)) {
    try {
      execFileSync("node", [new URL(import.meta.url).pathname, "apply", b.batch], { stdio: "pipe" });
      const rep = readJSON(`${AUDIT}/batches/${b.batch}.applied.json`, {});
      total.batches++;
      for (const k of ["applied", "rejected", "notReached", "spotChecks", "spotChecksFailed", "spotChecksUnconfirmed"]) total[k] += rep[k] || 0;
      total.requeued += (rep.requeued || []).length;
      for (const k of ["conflicts", "editor", "removals", "spanishStale"]) for (const x of rep[k] || []) attention.push(`${b.batch} ${k}: ${x}`);
      console.log(`${b.batch}: ${rep.applied} applied, ${rep.rejected} rejected, ${(rep.requeued || []).length} requeued`);
    } catch (e) { attention.push(`${b.batch} FAILED TO APPLY: ${String(e.stderr || e.message).split("\n").find((l) => /Error/.test(l)) || e.message}`); }
  }
  console.log(JSON.stringify(total));
  if (attention.length) console.log("NEEDS ATTENTION:\n" + attention.join("\n"));
  const still = openBatches().filter((x) => !(x.researched && x.verified));
  if (still.length) console.log("not finished: " + still.map((x) => `${x.batch}(${x.researched ? "researched, not verified" : "not researched"})`).join(", "));
}

if (cmd === "status") status();
else if (cmd === "plan") plan();
else if (cmd === "release") release();
else if (cmd === "apply-ready") await applyReady();
else if (cmd === "next") next();
else if (cmd === "apply") { sync(); apply(); sync(); }
else if (cmd === "sync") { sync(); console.log("ledger synced"); }
else if (cmd === "logs") writeLogs(readJSON(APPLIED, []));
else console.log("usage: ledger.mjs status | plan | apply-ready | release <batch…> | next --kind codex|remedy|condition|lesson|method [--n 18] [--file f] [--count k] | apply <batch> [--dry]");
