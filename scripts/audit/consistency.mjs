// Pass 1c: does the library contradict itself?
//   node scripts/audit/consistency.mjs      (no network; results in data/factcheck/audit/consistency.json)
// A statement made twice should say the same thing both times: on a codex sheet and its remedy, in English
// and Spanish, in a headline rating and the text under it. Every flag here is a pair of the library's own
// statements that cannot both stand; which one is wrong is for the researcher to settle from sources.
import { P, AUDIT, readJSON, writeJSON, loadRecords, slugify } from "./lib.mjs";
import fs from "node:fs";

const recs = loadRecords();
const codex = recs.filter((r) => r.kind === "codex");
const remedies = recs.filter((r) => r.kind === "remedy");
const out = {};
const flag = (id, level, what, note) => (out[id] ??= []).push({ level, what, note });
const lc = (s) => String(s || "").toLowerCase();
const FATAL = /\b(fatal|fatalit|death|deaths|died|lethal|kill|deadly)\b/i;

// ---- codex: one species, one sheet ----
const seen = new Map();
for (const r of codex) {
  const e = r.entry;
  const k = lc(e.scientific);
  if (seen.has(k)) flag(r.id, "high", "duplicate", `also in ${seen.get(k).file}`);
  seen.set(k, r);
  const sh = new Set(e.shelves || []);
  const threatened = ["VU", "EN", "CR", "EW"].includes(e.iucn);
  if (sh.has("endangered") && e.iucn && !threatened) flag(r.id, "high", "iucn", `on the endangered shelf but iucn is ${e.iucn}`);
  if (e.iucn === "EX" && !/extinct/i.test(e.summary + (e.funFact || ""))) flag(r.id, "medium", "iucn", "iucn is EX but the text does not say the species is extinct");
  const text = [e.summary, e.edibilityNote, e.funFact, e.lore, ...(e.abilities || []), e.medicinal?.cautions].join(" ");
  if (e.edibility === "edible" && FATAL.test((e.edibilityNote || "").replace(/[^.]*(look-?alike|not (deadly|fatal|lethal)|kill (tape)?worm|parasite)[^.]*\./gi, ""))) flag(r.id, "high", "edibility", `rated plainly "edible" while its own note speaks of death: "${e.edibilityNote}"`);
  if (e.edibility === "edible" && sh.has("toxic")) flag(r.id, "medium", "edibility", 'rated "edible" but shelved as toxic');
  if (sh.has("edible") && ["toxic", "deadly", "not-edible"].includes(e.edibility)) flag(r.id, "high", "edibility", `on the edible shelf but edibility is "${e.edibility}"`);
  if (sh.has("deadly") && e.kingdom !== "Animalia" && e.edibility && !["deadly", "toxic", "edible-with-care"].includes(e.edibility)) flag(r.id, "high", "edibility", `on the deadly shelf but edibility is "${e.edibility}"`);
  if (e.medicinal && !sh.has("medicinal")) flag(r.id, "low", "shelves", "has a medicinal block but is not on the medicinal shelf");
  if (e.kingdom === "Animalia" && !e.animal) flag(r.id, "low", "structure", "an animal with no animal block");
  if (e.kingdom !== "Animalia" && e.animal) flag(r.id, "medium", "structure", `kingdom ${e.kingdom} but has an animal block`);
  if (sh.has("venomous") && e.kingdom !== "Animalia") flag(r.id, "medium", "shelves", "venomous shelf is for animals");
  if (sh.has("ocean") && sh.has("freshwater") && !/anadrom|catadrom|estuar|brackish|migrat|both|sea and|river/i.test(text + (e.animal?.habitat || ""))) flag(r.id, "low", "shelves", "on both the ocean and freshwater shelves without the text explaining why");
}

// ---- English and Spanish sheets must describe the same thing ----
for (const f of fs.readdirSync(P("data/codex")).filter((x) => x.endsWith(".json"))) {
  const en = readJSON(P("data/codex", f));
  const es = readJSON(P("data/codex-es", f), null);
  if (!es) { console.log(`no Spanish file for ${f}`); continue; }
  if (es.length !== en.length) console.log(`${f}: ${en.length} English sheets, ${es.length} Spanish`);
  en.forEach((e, i) => {
    const s = es[i];
    const id = `codex:${slugify(e.scientific)}`;
    if (!s || s.scientific !== e.scientific) return flag(id, "high", "spanish", `Spanish file has "${s?.scientific}" at this position`);
    for (const k of ["summary", "edibilityNote", "lore", "funFact", "nativeRange"]) if (e[k] && !s[k]) flag(id, "medium", "spanish", `Spanish sheet lacks ${k}`);
    if (e.medicinal?.cautions && !s.medicinal?.cautions) flag(id, "high", "spanish", "Spanish sheet lacks the medicinal cautions");
    if ((e.abilities || []).length !== (s.abilities || []).length) flag(id, "low", "spanish", "different number of abilities in Spanish");
    // a number in a safety sentence should survive translation
    const nums = (t) => (String(t || "").match(/\d+(?:[.,]\d+)?/g) || []).map((x) => x.replace(",", ".")).sort().join(" ");
    for (const [a, b, k] of [[e.edibilityNote, s.edibilityNote, "edibilityNote"], [e.medicinal?.cautions, s.medicinal?.cautions, "medicinal.cautions"]])
      if (a && b && nums(a) !== nums(b)) flag(id, "medium", "spanish", `figures differ between English and Spanish in ${k}: [${nums(a)}] vs [${nums(b)}]`);
  });
}

// ---- remedies ----
const codexBySlug = new Map(codex.map((r) => [slugify(r.entry.scientific), r]));
const bySci = new Map();
for (const r of remedies) bySci.set(lc(r.entry.scientific), r);
const RANK = { strong: 3, moderate: 2, limited: 1, traditional: 0, against: -1 };
for (const r of remedies) {
  const e = r.entry;
  const s = e.safety || {};
  // the same plant filed twice under a synonym
  for (const syn of e.synonyms || []) {
    const other = bySci.get(lc(syn));
    if (other && other !== r) flag(r.id, "high", "duplicate", `lists ${syn} as a synonym, which has its own remedy (${other.id})`);
  }
  // against its codex sheet
  const c = codexBySlug.get(e.slug)?.entry;
  if (c) {
    if (c.family && e.family && lc(c.family) !== lc(e.family)) flag(r.id, "medium", "family", `remedy says ${e.family}; codex sheet says ${c.family}`);
    if (c.scientific !== e.scientific) flag(r.id, "low", "name", `remedy "${e.scientific}" vs codex "${c.scientific}"`);
    const ce = c.medicinal?.evidence;
    if (ce && e.evidence && Math.abs((RANK[ce] ?? 1) - RANK[e.evidence]) >= 2) flag(r.id, "high", "evidence", `codex sheet grades the evidence "${ce}"; the remedy grades it "${e.evidence}"`);
    if (["toxic", "deadly"].includes(c.edibility) && s.rating === "generally safe") flag(r.id, "high", "safety", `codex sheet rates the plant "${c.edibility}"; the remedy is rated "generally safe"`);
    if (/pregnan/i.test(c.medicinal?.cautions || "") && ["likely safe", "insufficient data"].includes(s.pregnancy) && /avoid|not (be )?use|contraindicat|danger|unsafe/i.test(c.medicinal.cautions.match(/[^.]*pregnan[^.]*/i)?.[0] || "")) flag(r.id, "high", "safety", `codex sheet warns about pregnancy ("${c.medicinal.cautions.match(/[^.]*pregnan[^.]*/i)[0].trim()}"); the remedy says "${s.pregnancy}"`);
  }
  // headline against detail
  const detail = [s.toxicity, ...(s.sideEffects || []), ...(s.contraindications || [])].join(" ");
  if (s.rating === "generally safe" && FATAL.test(detail)) flag(r.id, "high", "safety", `rated "generally safe" while its own safety text speaks of death: "${detail.match(new RegExp(`[^.]*${FATAL.source}[^.]*`, "i"))?.[0]?.trim().slice(0, 220)}"`);
  if (s.rating === "generally safe" && (s.interactions || []).some((x) => x.severity === "major")) flag(r.id, "medium", "safety", `rated "generally safe" with a major interaction (${s.interactions.filter((x) => x.severity === "major").map((x) => x.with).join(", ")})`);
  if (["toxic", "significant risk"].includes(s.rating) && s.pregnancy === "likely safe") flag(r.id, "high", "safety", `rated "${s.rating}" but pregnancy "likely safe"`);
  if (s.rating === "toxic" && !["avoid", "contraindicated"].includes(s.pregnancy)) flag(r.id, "high", "safety", `rated "toxic" but pregnancy is "${s.pregnancy ?? "blank"}"`);
  if ((e.actions || []).some((a) => /emmenagogue|uterotonic/.test(a)) && ["likely safe", "insufficient data", undefined].includes(s.pregnancy)) flag(r.id, "high", "safety", `listed as ${e.actions.filter((a) => /emmenagogue|uterotonic/.test(a)).join(" / ")} but pregnancy is "${s.pregnancy ?? "blank"}"`);
  if (s.pregnancy === "likely safe" && /pregnan/i.test((s.contraindications || []).join(" "))) flag(r.id, "high", "safety", 'pregnancy "likely safe" but pregnancy is among the contraindications');
  if (!s.pregnancy) flag(r.id, "medium", "safety", "no statement on pregnancy");
  if (["toxic", "significant risk"].includes(s.rating) && (e.preparations || []).some((p) => p.amount) && !/not for home|never|only under|medical supervision|prescription|pharmac|licensed|not be (self|used)|no (safe )?(home )?dos/i.test(JSON.stringify(e.preparations) + (s.toxicity || "") + e.summary)) flag(r.id, "high", "safety", `rated "${s.rating}" and gives an amount, without saying it is not for home use`);
  // evidence grades and their sources
  const grades = (e.uses || []).map((u) => RANK[u.evidence]).filter((x) => x !== undefined);
  if (grades.length && e.evidence && RANK[e.evidence] > Math.max(...grades)) flag(r.id, "high", "evidence", `overall evidence "${e.evidence}" is higher than any single use (${(e.uses || []).map((u) => u.evidence).join(", ")})`);
  (e.uses || []).forEach((u, i) => {
    const src = u.sources || [];
    if (src.some((n) => !Number.isInteger(n) || n < 0 || n >= (e.sources || []).length)) flag(r.id, "high", "citation", `uses[${i}] (${u.condition}) cites a source number that does not exist`);
    if (["strong", "moderate", "against"].includes(u.evidence) && !src.length) flag(r.id, "high", "citation", `uses[${i}] (${u.condition}) is graded "${u.evidence}" with no source`);
    if (["strong", "moderate"].includes(u.evidence) && src.length && src.every((n) => /wikipedia|henriettes|naeb\.brit|gbif\.org|sourcelibrary/i.test(e.sources[n]?.url || ""))) flag(r.id, "high", "citation", `uses[${i}] (${u.condition}) is graded "${u.evidence}" on sources that are not clinical evidence`);
    if (u.evidence === "strong" && !/approved|licen[sc]ed|drug|medicine|systematic|meta-analy|cochrane|guideline|first-line|WHO/i.test(u.summary + (e.regulatory?.drug || ""))) flag(r.id, "medium", "evidence", `uses[${i}] (${u.condition}) is graded "strong" but its summary names no approved medicine, review or guideline`);
  });
  const cited = new Set((e.uses || []).flatMap((u) => u.sources || []));
  if ((e.sources || []).length && !cited.size) flag(r.id, "low", "citation", "no use points at any source");
  (e.preparations || []).forEach((p, i) => {
    if (p.amount && !/[A-Z]{2,}|monograph|pharmacop|commission|trial|study|tradition|classical|textbook|according|records?|label|\(\d{4}\)|et al/i.test(p.amount)) flag(r.id, "high", "dose", `preparations[${i}] gives an amount with no attribution: "${p.amount}"`);
  });
  if (e.regulatory?.ema && e.regulatory.ema !== "none" && !(e.sources || []).some((x) => /ema\.europa\.eu/i.test(x.url))) flag(r.id, "medium", "regulatory", `says there is an EMA monograph ("${e.regulatory.ema}") but cites none`);
  if (e.regulatory?.who === true && !(e.sources || []).some((x) => /who\.int/i.test(x.url) || /WHO/.test(x.title))) flag(r.id, "medium", "regulatory", "says there is a WHO monograph but cites none");
}

writeJSON(`${AUDIT}/consistency.json`, out);
const all = Object.values(out).flat();
const by = (k) => all.reduce((m, f) => ((m[f[k]] = (m[f[k]] || 0) + 1), m), {});
console.log(`${all.length} internal contradictions or gaps in ${Object.keys(out).length} records`, by("what"), by("level"));
