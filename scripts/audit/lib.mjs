// Shared helpers for the fact-check audit (scripts/audit/*).
// A "record" is one hand-written thing the library asserts: a codex sheet, an Apothecary remedy,
// a condition's red-flag text, a school lesson or a field method.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

export const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
export const P = (...a) => path.join(ROOT, ...a);
export const AUDIT = P("data/factcheck/audit");
export const readJSON = (f, fallback) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : fallback);
export const writeJSON = (f, v) => {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify(v, null, 1) + "\n");
};
export const hash = (v) => crypto.createHash("sha1").update(JSON.stringify(v)).digest("hex").slice(0, 12);
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const today = () => new Date().toISOString().slice(0, 10);

export const slugify = (s) =>
  s.normalize("NFKD").replace(/[×]/g, "x").replace(/[^\w\s-]/g, "").trim().toLowerCase().replace(/\s+/g, "-");

const jsonFiles = (dir) => fs.readdirSync(P(dir)).filter((f) => f.endsWith(".json") && !f.startsWith("_")).sort();

/** Every record, with the file and position it lives at. */
export function loadRecords() {
  const out = [];
  for (const f of jsonFiles("data/codex")) {
    const arr = readJSON(P("data/codex", f));
    arr.forEach((entry, index) => out.push({ id: `codex:${slugify(entry.scientific)}`, kind: "codex", file: `data/codex/${f}`, index, entry }));
  }
  for (const f of jsonFiles("data/apothecary/remedies")) {
    const arr = readJSON(P("data/apothecary/remedies", f));
    arr.forEach((entry, index) => out.push({ id: `remedy:${entry.slug}`, kind: "remedy", file: `data/apothecary/remedies/${f}`, index, entry }));
  }
  readJSON(P("data/apothecary/conditions.json"), []).forEach((entry, index) =>
    out.push({ id: `condition:${entry.id}`, kind: "condition", file: "data/apothecary/conditions.json", index, entry }),
  );
  for (const f of jsonFiles("data/school/grades")) {
    const g = readJSON(P("data/school/grades", f));
    (g.units || []).forEach((u, ui) =>
      (u.lessons || []).forEach((entry, li) =>
        out.push({ id: `lesson:${entry.slug}`, kind: "lesson", file: `data/school/grades/${f}`, index: [ui, li], entry }),
      ),
    );
  }
  const methods = readJSON(P("data/school/methods.json"), []);
  (Array.isArray(methods) ? methods : methods.methods || []).forEach((entry, index) =>
    out.push({ id: `method:${entry.id || entry.slug}`, kind: "method", file: "data/school/methods.json", index, entry }),
  );
  return out;
}

// Several researchers run at once, each calling these lookups. The registries limit requests per address, so the
// pause between calls to one host is shared by every process on this machine: each call reserves the next free slot.
import os from "node:os";
const GAP = { "eutils.ncbi.nlm.nih.gov": 400, "api.inaturalist.org": 1100, "www.ebi.ac.uk": 250, "api.crossref.org": 150, "api.gbif.org": 60, "archive.org": 600, "api.checklistbank.org": 200 };
export async function throttle(url) {
  let host;
  try { host = new URL(url).hostname; } catch { return; }
  const gap = GAP[host] ?? (/wikipedia\.org$/.test(host) ? 150 : 0);
  if (!gap) return;
  const dir = path.join(os.tmpdir(), "nl-audit-throttle");
  fs.mkdirSync(dir, { recursive: true });
  const lock = path.join(dir, `${host}.lock`);
  const stamp = path.join(dir, `${host}.at`);
  for (let i = 0; i < 600; i++) {
    try { fs.mkdirSync(lock); } catch {
      try { if (Date.now() - fs.statSync(lock).mtimeMs > 8000) fs.rmdirSync(lock); } catch {}
      await sleep(30 + Math.floor(70 * (i % 7) / 7));
      continue;
    }
    let wait = 0;
    try {
      let last = 0;
      try { last = Number(fs.readFileSync(stamp, "utf8")) || 0; } catch {}
      const at = Math.max(Date.now(), last + gap);
      fs.writeFileSync(stamp, String(at));
      wait = at - Date.now();
    } finally { try { fs.rmdirSync(lock); } catch {} }
    if (wait > 0) await sleep(Math.min(wait, 120000));
    return;
  }
}

const UA = { "User-Agent": "citation-and-taxonomy-checker/1.0", Accept: "application/json" };
/** GET JSON with retries on 429 / 5xx. Returns null when the resource does not exist. */
export async function getJSON(url, { tries = 5, headers = {} } = {}) {
  for (let i = 0; i < tries; i++) {
    try {
      await throttle(url);
      const r = await fetch(url, { headers: { ...UA, ...headers }, signal: AbortSignal.timeout(30000) });
      if (r.status === 429 || r.status >= 500) {
        await sleep(2500 * (i + 1));
        continue;
      }
      if (!r.ok) return null;
      return await r.json();
    } catch {
      await sleep(2000 * (i + 1));
    }
  }
  return undefined; // undefined = could not reach, as opposed to null = not there
}

/** Run fn over items with a fixed number of workers and an optional pause between calls. */
export async function pool(items, n, fn, pause = 0) {
  let i = 0;
  const out = new Array(items.length);
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (i < items.length) {
        const k = i++;
        out[k] = await fn(items[k], k);
        if (pause) await sleep(pause);
      }
    }),
  );
  return out;
}

const STOP = new Set("a an the of in on for and or to with by from as at is are its their study trial review effects effect".split(" "));
export const tokens = (s) =>
  new Set(
    String(s || "")
      .toLowerCase()
      .normalize("NFKD")
      .replace(/<[^>]+>/g, " ")
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2 && !STOP.has(w)),
  );
/** Share of the found title's words that appear in the cited title (0–1). */
export function overlap(cited, found) {
  const a = tokens(cited);
  const b = tokens(found);
  if (!a.size || !b.size) return 0;
  let hit = 0;
  for (const w of b) if (a.has(w)) hit++;
  return hit / b.size;
}

/** Read and write a value at a path such as "medicinal.uses[1].use" or "abilities[2]". */
export function parsePath(p) {
  const parts = [];
  for (const m of p.matchAll(/([^.[\]]+)|\[(\d+|\+)\]/g)) parts.push(m[1] !== undefined ? m[1] : m[2] === "+" ? "+" : Number(m[2]));
  return parts;
}
export function getAt(obj, p) {
  let cur = obj;
  for (const k of parsePath(p)) {
    if (cur == null) return undefined;
    cur = cur[k];
  }
  return cur;
}
export function setAt(obj, p, value) {
  const parts = parsePath(p);
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const k = parts[i];
    if (cur[k] == null) cur[k] = typeof parts[i + 1] === "number" || parts[i + 1] === "+" ? [] : {};
    cur = cur[k];
  }
  const last = parts.at(-1);
  if (last === "+") cur.push(value);
  else cur[last] = value;
}
export function deleteAt(obj, p) {
  const parts = parsePath(p);
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) cur = cur?.[parts[i]];
  if (cur == null) return;
  const last = parts.at(-1);
  if (Array.isArray(cur)) cur.splice(last, 1);
  else delete cur[last];
}
