// Pass 1b: does every cited source exist, and is it the work the entry says it is?
//   node scripts/audit/sources.mjs          (resumable; results in data/factcheck/audit/sources.json)
// Each of the Apothecary's sources is looked up where it is registered:
//   PubMed ids in NCBI, PMC and Europe PMC ids in Europe PMC, DOIs in Crossref, GBIF keys in GBIF,
//   everything else by opening the address.
// The registered title, first author and year are compared with the citation as written. A source that
// resolves to a different paper is the commonest way a reference list goes wrong, so that is the main flag.
import { P, AUDIT, readJSON, writeJSON, getJSON, pool, loadRecords, sleep, overlap, tokens } from "./lib.mjs";

const OUT = `${AUDIT}/sources.json`;
const CACHE = P("data/raw/audit-sources-cache.json"); // by URL; not committed
const cache = readJSON(CACHE, {});
const save = () => writeJSON(CACHE, cache);
for (const [u, c] of Object.entries(cache)) if (!c.reached || c.http === 429 || c.http === 503) delete cache[u];
const remedies = loadRecords().filter((r) => r.kind === "remedy");
const all = remedies.flatMap((r) => (r.entry.sources || []).map((s, i) => ({ id: r.id, i, url: s.url, title: s.title, r })));
const need = (re) => [...new Set(all.filter((s) => re.test(s.url) && !cache[s.url]).map((s) => s.url))];
const strip = (t) => String(t || "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
const H = { "User-Agent": "citation-and-taxonomy-checker/1.0" };

// ---- PubMed ----
const pmid = (u) => u.match(/pubmed\.ncbi\.nlm\.nih\.gov\/(\d+)/)?.[1];
{
  const urls = need(/pubmed\.ncbi\.nlm\.nih\.gov\/\d+/);
  console.log(`PubMed: ${urls.length} to look up`);
  for (let k = 0; k < urls.length; k += 150) {
    const chunk = urls.slice(k, k + 150);
    const j = await getJSON(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&retmode=json&id=${chunk.map(pmid).join(",")}`);
    for (const u of chunk) {
      const v = j?.result?.[pmid(u)];
      cache[u] = !j ? { reg: "pubmed", reached: false } : !v || v.error ? { reg: "pubmed", reached: true, exists: false }
        : { reg: "pubmed", reached: true, exists: true, title: strip(v.title), author: v.sortfirstauthor, year: (v.pubdate || "").slice(0, 4), journal: v.source };
    }
    save();
    await sleep(400);
  }
}

// ---- Europe PMC (its own article pages, and PMC ids wherever they are linked) ----
const epmcId = (u) => {
  let m = u.match(/europepmc\.org\/(?:article|abstract)\/(MED|PMC|AGR)\/([A-Za-z0-9]+)/i);
  if (m) return { src: m[1].toUpperCase(), id: m[2] };
  m = u.match(/ncbi\.nlm\.nih\.gov\/(?:pmc\/)?articles\/(PMC\d+)/i);
  return m ? { src: "PMC", id: m[1] } : null;
};
{
  const urls = [...new Set(all.filter((s) => epmcId(s.url) && !cache[s.url]).map((s) => s.url))];
  console.log(`Europe PMC: ${urls.length} to look up`);
  for (let k = 0; k < urls.length; k += 40) {
    const chunk = urls.slice(k, k + 40);
    const q = chunk.map((u) => { const { src, id } = epmcId(u); return src === "PMC" ? `PMCID:${id}` : `(EXT_ID:${id} AND SRC:${src})`; }).join(" OR ");
    const j = await getJSON(`https://www.ebi.ac.uk/europepmc/webservices/rest/search?format=json&resultType=lite&pageSize=100&query=${encodeURIComponent(q)}`);
    for (const u of chunk) {
      const { src, id } = epmcId(u);
      const v = j?.resultList?.result?.find((x) => (src === "PMC" ? x.pmcid === id : x.id === id && x.source === src));
      cache[u] = !j ? { reg: "europepmc", reached: false } : !v ? { reg: "europepmc", reached: true, exists: false }
        : { reg: "europepmc", reached: true, exists: true, title: strip(v.title), author: (v.authorString || "").split(/[ ,]/)[0], year: v.pubYear, journal: v.journalTitle };
    }
    save();
    await sleep(300);
  }
  // PMC ids Europe PMC does not hold: ask NCBI before calling them missing
  const miss = urls.filter((u) => cache[u].exists === false && epmcId(u).src === "PMC");
  for (let k = 0; k < miss.length; k += 100) {
    const chunk = miss.slice(k, k + 100);
    const j = await getJSON(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pmc&retmode=json&id=${chunk.map((u) => epmcId(u).id.replace("PMC", "")).join(",")}`);
    for (const u of chunk) {
      const v = j?.result?.[epmcId(u).id.replace("PMC", "")];
      if (v && !v.error && v.title) cache[u] = { reg: "pmc", reached: true, exists: true, title: strip(v.title), author: v.sortfirstauthor || v.authors?.[0]?.name, year: (v.pubdate || "").slice(0, 4), journal: v.source };
    }
    save();
    await sleep(400);
  }
}

// ---- DOIs ----
const doi = (u) => decodeURIComponent(u.match(/doi\.org\/(10\.[^?#\s]+)/)?.[1] || "");
{
  const urls = need(/doi\.org\/10\./);
  console.log(`DOI: ${urls.length} to look up`);
  let n = 0;
  await pool(urls, 4, async (u) => {
    const j = await getJSON(`https://api.crossref.org/works/${encodeURIComponent(doi(u))}`, { tries: 4 });
    if (j?.message) {
      const m = j.message;
      cache[u] = { reg: "crossref", reached: true, exists: true, title: strip([m.title?.[0], m.subtitle?.[0]].filter(Boolean).join(": ")), author: m.author?.[0]?.family, year: String(m.issued?.["date-parts"]?.[0]?.[0] || ""), journal: m["container-title"]?.[0] };
    } else {
      // not a Crossref DOI (DataCite, a book chapter…): does the DOI at least resolve?
      const h = await getJSON(`https://doi.org/api/handles/${encodeURIComponent(doi(u)).replace(/%2F/g, "/")}`, { tries: 3 });
      cache[u] = h === undefined && j === undefined ? { reg: "doi", reached: false } : { reg: "doi", reached: true, exists: h?.responseCode === 1 };
    }
    if (++n % 100 === 0) { save(); console.log(`  doi ${n}/${urls.length}`); }
  }, 120);
  save();
}

// ---- GBIF species pages ----
{
  const urls = need(/gbif\.org\/species\/\d+/);
  console.log(`GBIF: ${urls.length} to look up`);
  await pool(urls, 4, async (u) => {
    const j = await getJSON(`https://api.gbif.org/v1/species/${u.match(/species\/(\d+)/)[1]}`);
    cache[u] = j === undefined ? { reg: "gbif", reached: false } : !j ? { reg: "gbif", reached: true, exists: false }
      : { reg: "gbif", reached: true, exists: true, title: j.scientificName, canonical: j.canonicalName, status: j.taxonomicStatus, accepted: j.accepted, family: j.family };
  }, 60);
  save();
}

// ---- everything else: open the address ----
{
  const known = /pubmed\.ncbi\.nlm\.nih\.gov\/\d+|doi\.org\/10\.|gbif\.org\/species\/\d+/;
  const urls = [...new Set(all.filter((s) => !known.test(s.url) && !epmcId(s.url) && !cache[s.url]).map((s) => s.url))];
  console.log(`Other addresses: ${urls.length} to open`);
  const byHost = new Map();
  for (const u of urls) { const h = new URL(u).hostname; byHost.set(h, [...(byHost.get(h) || []), u]); }
  let n = 0;
  await pool([...byHost.values()], 8, async (list) => {
    let dead = 0; // a host that does not answer three times running is not asked ninety more times
    for (const u of list) {
      let res = { reg: "web", reached: false };
      for (let t = 0; t < 2 && !res.reached && dead < 3; t++) {
        try {
          const r = await fetch(u, { headers: { ...H, Accept: "text/html,application/pdf,*/*" }, redirect: "follow", signal: AbortSignal.timeout(15000) });
          const type = r.headers.get("content-type") || "";
          let title = "";
          if (r.ok && /html/.test(type)) title = strip((await r.text()).slice(0, 200000).match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]).slice(0, 200);
          else await r.body?.cancel();
          if ((r.status === 429 || r.status === 503) && t === 0) { await r.body?.cancel(); await sleep(30000); continue; }
          res = { reg: "web", reached: true, http: r.status, exists: r.status === 404 || r.status === 410 ? false : r.ok ? true : undefined, title, finalUrl: r.url !== u ? r.url : undefined };
        } catch { await sleep(1500); }
      }
      dead = res.reached ? 0 : dead + 1;
      cache[u] = res;
      if (++n % 100 === 0) { save(); console.log(`  web ${n}/${urls.length}`); }
      await sleep(/ema\.europa\.eu/.test(u) ? 4000 : 700);
    }
  });
  save();
}

// ---- judge each citation ----
const surname = (c) => String(c || "").normalize("NFKD").replace(/[^\w\s-]/g, "").trim().split(/\s+/)[0]?.toLowerCase();
function judge(s) {
  const c = cache[s.url];
  if (!c || !c.reached) return { status: "unreachable" };
  if (c.exists === false) return { status: "missing", note: c.reg === "web" ? `address returns HTTP ${c.http}` : `no such record in ${c.reg}` };
  if (c.reg === "web") {
    if (c.exists === undefined) return { status: "blocked", note: `HTTP ${c.http}; the site refused an automated check` };
    const gone = /not found|page not found|404|no longer available|error/i.test(c.title || "");
    return gone ? { status: "missing", note: `opens, but the page says: "${c.title}"`, found: c.title } : { status: "opens", found: c.title };
  }
  if (c.reg === "doi") return { status: "opens", note: "DOI resolves; not registered with Crossref, so the title was not compared" };
  if (c.reg === "gbif") {
    const names = [s.r.entry.scientific, ...(s.r.entry.synonyms || [])].map((x) => x.toLowerCase());
    const hit = names.some((nm) => (c.canonical || "").toLowerCase() === nm || (c.accepted || "").toLowerCase().startsWith(nm));
    const genus = names.some((nm) => (c.canonical || "").toLowerCase().split(" ")[0] === nm.split(" ")[0]);
    return hit ? { status: "ok", found: c.title } : { status: genus ? "ok-loose" : "mismatch", found: `${c.title} (${c.status}${c.accepted ? `, accepted: ${c.accepted}` : ""})`, note: "the GBIF page is for a different name than the remedy or its listed synonyms" };
  }
  const o = overlap(s.title, c.title);
  const cited = s.title.toLowerCase();
  const au = surname(c.author);
  const hasAuthor = au && au.length > 1 && new RegExp(`\\b${au}\\b`).test(cited.normalize("NFKD").replace(/[^\w\s-]/g, "")) && cited.normalize("NFKD").replace(/[^\w\s-]/g, "").includes(au);
  const years = [...s.title.matchAll(/\b(1[5-9]\d\d|20\d\d)\b/g)].map((m) => Number(m[1]));
  const hasYear = c.year && years.includes(Number(c.year));
  const nearYear = c.year && years.some((y) => Math.abs(y - Number(c.year)) <= 1);
  const found = `${c.author ? c.author + ". " : ""}${c.title} ${c.journal || ""} ${c.year || ""}`.replace(/\s+/g, " ").trim();
  // the plant's own name in the registered title is weak support for a citation written as a description
  const nameWords = tokens([s.r.entry.scientific, s.r.entry.common, ...(s.r.entry.synonyms || [])].join(" "));
  const onTopic = [...tokens(c.title)].some((w) => nameWords.has(w) && w.length > 4);
  let status;
  if (o >= 0.6) status = "ok";
  else if (o >= 0.35 || (hasAuthor && nearYear)) status = "ok-loose";
  else if (onTopic && (hasAuthor || hasYear)) status = "ok-loose";
  else status = "mismatch";
  const note = [];
  if (status === "mismatch") note.push(`registered title shares ${Math.round(o * 100)}% of its words with the citation${onTopic ? "; it does name the plant" : "; it does not name the plant"}`);
  if (status !== "mismatch" && years.length && c.year && !nearYear) note.push(`cited year ${years.join("/")} but published ${c.year}`);
  if (status !== "mismatch" && /^[A-Z][\w'-]+ [A-Z]{1,3}\b/.test(s.title) && au && !hasAuthor) note.push(`cited first author differs: registered first author is ${c.author}`);
  return { status: note.length && status === "ok" ? "ok-loose" : status, found, note: note.join("; ") || undefined };
}

const out = {};
const tally = {};
for (const s of all) {
  const j = judge(s);
  tally[j.status] = (tally[j.status] || 0) + 1;
  (out[s.id] ??= []).push({ i: s.i, url: s.url, cited: s.title, ...j });
}
// one address cited as several different volumes or parts
const byUrl = new Map();
for (const s of all) byUrl.set(s.url, [...(byUrl.get(s.url) || []), s]);
let multi = 0;
for (const [url, list] of byUrl) {
  const vols = new Set(list.map((s) => s.title.match(/\bvol(?:ume)?\.?\s*(\d+)/i)?.[1]).filter(Boolean));
  // WHO's record 10665/42052 really does hold all four volumes of its monographs (checked against the repository, 2026-11-29)
  if (vols.size > 1 && !/10665\/42052/.test(url))
    for (const s of list) {
      const row = out[s.id].find((x) => x.i === s.i);
      row.note = [row.note, `the same address is cited elsewhere as volumes ${[...vols].sort().join(", ")}; it can be only one of them`].filter(Boolean).join("; ");
      if (row.status === "opens" || row.status === "ok" || row.status === "blocked") row.status = "ambiguous";
      multi++;
    }
}
writeJSON(OUT, out);
const final = {};
for (const rows of Object.values(out)) for (const r of rows) final[r.status] = (final[r.status] || 0) + 1;
console.log(`${all.length} citations in ${remedies.length} remedies:`, final, `(${multi} share an address across volumes)`);
