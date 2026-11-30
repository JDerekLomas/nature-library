// Reference lookups for fact-checking, straight from the registries (no search engine needed).
//   node scripts/audit/lookup.mjs gbif "Atropa bella-donna"       name, status, family, synonyms
//   node scripts/audit/lookup.mjs iucn "Panthera tigris"          Red List category, with the assessment's citation, year and DOI
//   node scripts/audit/lookup.mjs inat "Sambucus nigra"           iNaturalist's current name and lineage (the house standard)
//   node scripts/audit/lookup.mjs col "Rosmarinus officinalis"    Catalogue of Life: accepted name, status, classification
//   node scripts/audit/lookup.mjs pubmed 22766196                 a paper by PubMed id, with its abstract
//   node scripts/audit/lookup.mjs pubmed "ginger warfarin interaction systematic review" [n]   search PubMed, most relevant first
//   node scripts/audit/lookup.mjs epmc PMC5679838                 Europe PMC record by PMC or PubMed id, with abstract
//   node scripts/audit/lookup.mjs epmc 'TITLE:"frankincense in peril"' [n]   Europe PMC search (word searches come back most-cited first)
//   node scripts/audit/lookup.mjs fulltext PMC5679838 ["phrase"]  full text of an open-access paper (only the paragraphs with the phrase, if given)
//   node scripts/audit/lookup.mjs doi 10.1002/pca.2476            Crossref record for a DOI
//   node scripts/audit/lookup.mjs wiki "Greenland shark" [lang] [max chars]   plain text of a Wikipedia article (a finding aid, not a final source)
//   node scripts/audit/lookup.mjs wikisrc "Greenland shark" "392" [lang]      the article's source around a phrase, footnotes included
//   node scripts/audit/lookup.mjs ia '"because of the morals of the maids"'   full-text search of the Internet Archive's books, for quotations
//   node scripts/audit/lookup.mjs pdf <url> [pages, e.g. 1-15] [max chars]    text of a PDF
//   node scripts/audit/lookup.mjs fishbase "Somniosus microcephalus"          FishBase summary page
// Run lookups one at a time or with a pause between them: iNaturalist and NCBI both limit how fast they answer.
import { getJSON, sleep, throttle } from "./lib.mjs";

const [what, ...args] = process.argv.slice(2);
const q = args[0] || "";
const enc = encodeURIComponent;
const show = (v) => console.log(typeof v === "string" ? v : JSON.stringify(v, null, 1));
const strip = (t) => String(t || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();

const run = {
  async gbif() {
    const m = await getJSON(`https://api.gbif.org/v1/species/match?verbose=true&name=${enc(q)}`);
    if (!m?.usageKey) return show({ match: m?.matchType || "NONE", alternatives: m?.alternatives?.slice(0, 5).map((a) => `${a.scientificName} (${a.status})`) });
    const [u, syn, vern] = await Promise.all([getJSON(`https://api.gbif.org/v1/species/${m.usageKey}`), getJSON(`https://api.gbif.org/v1/species/${m.acceptedUsageKey || m.usageKey}/synonyms?limit=15`), getJSON(`https://api.gbif.org/v1/species/${m.usageKey}/vernacularNames?limit=40`)]);
    show({
      matchType: m.matchType, name: u.scientificName, status: u.taxonomicStatus, accepted: u.accepted, rank: u.rank,
      kingdom: u.kingdom, phylum: u.phylum, class: u.class, order: u.order, family: u.family, genus: u.genus,
      publishedIn: u.publishedIn, key: m.usageKey, page: `https://www.gbif.org/species/${m.usageKey}`,
      synonyms: syn?.results?.map((s) => s.scientificName),
      english: [...new Set((vern?.results || []).filter((v) => v.language === "eng").map((v) => v.vernacularName))].slice(0, 8),
    });
  },
  async iucn() {
    const j = await getJSON(`https://api.gbif.org/v1/species/search?datasetKey=19491596-35ae-4a91-9a98-85cf505f1bd3&q=${enc(q)}&limit=8`);
    const out = [];
    for (const x of j?.results || []) {
      const row = { name: x.scientificName, rank: x.rank, taxonomicStatus: x.taxonomicStatus, accepted: x.accepted, category: x.threatStatuses };
      if (x.taxonomicStatus === "ACCEPTED") {
        // the checklist carries each assessment's citation, with its year and DOI: cite that, since the Red List site refuses automated reading
        const [d, u] = await Promise.all([getJSON(`https://api.gbif.org/v1/species/${x.key}/distributions`), getJSON(`https://api.gbif.org/v1/species/${x.key}`)]);
        row.assessment = d?.results?.find((r) => r.threatStatus)?.source;
        row.redListPage = u?.references;
      }
      out.push(row);
    }
    show(out.length ? out : "no assessment under this name in the IUCN checklist (try the synonym, or the name GBIF and iNaturalist use)");
  },
  async inat() {
    const j = await getJSON(`https://api.inaturalist.org/v1/taxa?q=${enc(q)}&per_page=4&is_active=any`);
    const hits = j?.results || [];
    const full = hits.length ? (await getJSON(`https://api.inaturalist.org/v1/taxa/${hits.map((t) => t.id).join(",")}`))?.results || [] : [];
    show(hits.map((t) => {
      const f = full.find((x) => x.id === t.id) || t;
      return { id: t.id, name: t.name, rank: t.rank, active: t.is_active, common: t.preferred_common_name, matchedOn: t.matched_term, observations: t.observations_count, lineage: (f.ancestors || []).filter((a) => ["kingdom", "class", "order", "family"].includes(a.rank)).map((a) => `${a.rank} ${a.name}`).join(" > "), conservation: t.conservation_status && `${t.conservation_status.status} (${t.conservation_status.authority})`, page: `https://www.inaturalist.org/taxa/${t.id}` };
    }));
  },
  async col() {
    // Catalogue of Life (current release). For plants it follows the World Flora Online / Kew names.
    const j = await getJSON(`https://api.checklistbank.org/dataset/3LR/nameusage/search?q=${enc(q)}&content=SCIENTIFIC_NAME&type=EXACT&limit=6`);
    show((j?.result || []).map((r) => ({
      name: r.usage?.label, status: r.usage?.status, acceptedName: r.usage?.accepted?.label,
      classification: (r.classification || []).filter((c) => ["kingdom", "class", "order", "family"].includes(c.rank)).map((c) => `${c.rank} ${c.name}`).join(" > "),
      page: `https://www.catalogueoflife.org/data/taxon/${r.usage?.accepted?.id || r.id}`,
    })));
  },
  async pubmed() {
    let ids = /^\d+$/.test(q) ? [q] : (await getJSON(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmode=json&retmax=${args[1] || 8}&sort=relevance&term=${enc(q)}`))?.esearchresult?.idlist || [];
    if (!ids.length) return show("no results");
    const s = await getJSON(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&retmode=json&id=${ids.join(",")}`);
    for (const id of ids) {
      const v = s?.result?.[id];
      if (!v || v.error) { console.log(`${id}: no such PubMed record`); continue; }
      console.log(`\n${id} | ${(v.authors || []).slice(0, 3).map((a) => a.name).join(", ")}${v.authors?.length > 3 ? " et al." : ""} | ${v.title} | ${v.source} ${v.pubdate} | ${(v.pubtype || []).join(", ")} | https://pubmed.ncbi.nlm.nih.gov/${id}/`);
    }
    if (/^\d+$/.test(q)) {
      let text = "";
      for (let t = 0; t < 3 && !text; t++) {
        await throttle("https://eutils.ncbi.nlm.nih.gov/");
        const r = await fetch(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&rettype=abstract&retmode=text&id=${ids[0]}`).catch(() => null);
        const body = r?.ok ? (await r.text()).trim() : "";
        if (body && !/"error"|rate limit/i.test(body.slice(0, 200))) text = body;
        else await sleep(1500 * (t + 1));
      }
      if (!text) {
        const e = await getJSON(`https://www.ebi.ac.uk/europepmc/webservices/rest/search?format=json&resultType=core&query=${enc(`EXT_ID:${ids[0]} AND SRC:MED`)}`);
        text = strip(e?.resultList?.result?.[0]?.abstractText) || "(no abstract available from PubMed or Europe PMC)";
      }
      console.log("\n" + text);
    }
  },
  async epmc() {
    const byId = /^PMC\d+$/i.test(q) || /^\d+$/.test(q);
    const query = /^PMC\d+$/i.test(q) ? `PMCID:${q.toUpperCase()}` : /^\d+$/.test(q) ? `EXT_ID:${q} AND SRC:MED` : q;
    // a word search comes back newest first by default; most-cited first is closer to "the paper everyone means". Use TITLE:"…" to find a paper by its title.
    const j = await getJSON(`https://www.ebi.ac.uk/europepmc/webservices/rest/search?format=json&resultType=core&pageSize=${args[1] || 6}&query=${enc(query)}${byId ? "" : "&sort=" + enc("CITED desc")}`);
    const res = j?.resultList?.result || [];
    const authors = (a) => { const l = String(a || "").split(", "); return l.length > 4 ? `${l.slice(0, 3).join(", ")} et al. (${l.length} authors)` : a; };
    for (const x of res) console.log(`\n${x.source}/${x.id}${x.pmcid ? " " + x.pmcid : ""} | ${authors(x.authorString)} | ${strip(x.title)} | ${x.journalInfo?.journal?.title || ""} ${x.pubYear} | ${(x.pubTypeList?.pubType || []).join(", ")} | cited ${x.citedByCount ?? "?"}${x.doi ? ` | https://doi.org/${x.doi}` : ""}\n${res.length <= 2 ? strip(x.abstractText) : strip(x.abstractText).slice(0, 500)}`);
    if (!res.length) show("no results");
  },
  async fulltext() {
    // the full text of an open-access paper from Europe PMC, by PMC id; optional second argument: only paragraphs containing this word or phrase
    const id = q.toUpperCase().startsWith("PMC") ? q.toUpperCase() : `PMC${q}`;
    await throttle("https://www.ebi.ac.uk/");
    const r = await fetch(`https://www.ebi.ac.uk/europepmc/webservices/rest/${id}/fullTextXML`, { headers: { "User-Agent": "citation-and-taxonomy-checker/1.0" }, signal: AbortSignal.timeout(60000) }).catch(() => null);
    if (!r?.ok) return show(`no open full text for ${id} in Europe PMC (${r?.status ?? "no connection"}); the abstract is still available with: epmc ${id}`);
    const xml = await r.text();
    const paras = xml.replace(/<ref-list[\s\S]*?<\/ref-list>/g, "").split(/<\/p>|<\/title>|<\/td>/).map((p) => strip(p)).filter((p) => p.length > 40);
    const want = (args[1] || "").toLowerCase();
    const hit = want ? paras.filter((p) => p.toLowerCase().includes(want)) : paras;
    show(hit.length ? hit.join("\n\n").slice(0, Number(args[2] || 30000)) : `"${args[1]}" does not occur in the full text`);
  },
  async doi() {
    const j = await getJSON(`https://api.crossref.org/works/${enc(q.replace(/^https?:\/\/doi\.org\//, ""))}`);
    if (!j?.message) return show("Crossref has no record of this DOI (it may be registered elsewhere; try opening https://doi.org/" + q + ")");
    const m = j.message;
    show({ title: m.title?.[0], authors: (m.author || []).slice(0, 5).map((a) => `${a.family} ${a.given || ""}`.trim()), journal: m["container-title"]?.[0], year: m.issued?.["date-parts"]?.[0]?.[0], type: m.type, abstract: strip(m.abstract).slice(0, 1500) || undefined });
  },
  async wiki() {
    const lang = args[1] || "en";
    const j = await getJSON(`https://${lang}.wikipedia.org/w/api.php?action=query&format=json&prop=extracts&explaintext=1&redirects=1&converttitles=1&titles=${enc(q)}`);
    const p = Object.values(j?.query?.pages || {})[0];
    const max = Number(args[2] || 14000);
    show(p?.extract ? `${p.title}\nhttps://${lang}.wikipedia.org/wiki/${enc(p.title.replace(/ /g, "_"))}\n\n${p.extract.slice(0, max)}${p.extract.length > max ? `\n\n[cut at ${max} of ${p.extract.length} characters; pass a larger third argument for more]` : ""}` : "no such article");
  },
  async wikisrc() {
    // the article's source around a phrase, with its <ref> footnotes intact: this is how to find what a Wikipedia sentence rests on
    const lang = args[2] || "en";
    const j = await getJSON(`https://${lang}.wikipedia.org/w/api.php?action=query&format=json&prop=revisions&rvprop=content&rvslots=main&redirects=1&converttitles=1&titles=${enc(q)}`);
    const text = Object.values(j?.query?.pages || {})[0]?.revisions?.[0]?.slots?.main?.["*"];
    if (!text) return show("no such article");
    const phrase = (args[1] || "").toLowerCase();
    if (!phrase) return show(text.slice(0, 20000));
    const out = [];
    for (let i = text.toLowerCase().indexOf(phrase); i >= 0 && out.length < 5; i = text.toLowerCase().indexOf(phrase, i + 1)) out.push(text.slice(Math.max(0, i - 700), i + 1500));
    show(out.length ? out.join("\n\n-----\n\n") : `"${args[1]}" does not occur in the article's source`);
  },
  async ia() {
    // full-text search inside the Internet Archive's scanned books: the quickest way to find (or fail to find) a quotation
    const j = await getJSON(`https://archive.org/services/search/beta/page_production/?service_backend=fts&user_query=${enc(q)}&hits_per_page=${args[1] || 8}&page=1`);
    const h = j?.response?.body?.hits;
    if (!h?.hits?.length) return show("no pages in the Internet Archive's full text contain this (put an exact phrase in double quotes; try a shorter phrase, old spellings, or the original language)");
    console.log(`${h.total} pages match\n`);
    for (const x of h.hits) console.log(`${x.fields.title} | ${(x.fields.creator || []).join("; ")} | ${x.fields.year || ""} | page ${x.fields.page_num} | https://archive.org/details/${x.fields.identifier}\n   ${(x.highlight?.text || []).map((t) => t.replace(/\{\{\{|\}\}\}/g, "**").replace(/\s+/g, " ")).join(" … ")}\n`);
  },
  async pdf() {
    // the text of a PDF (monographs, assessment reports). Scanned PDFs with no text layer come back empty: say so rather than guess.
    const { execFileSync } = await import("node:child_process");
    const fs = await import("node:fs");
    const os = await import("node:os");
    const dir = fs.mkdtempSync(`${os.tmpdir()}/lookup-pdf-`);
    const r = await fetch(q, { headers: { "User-Agent": "citation-and-taxonomy-checker/1.0" }, redirect: "follow" }).catch(() => null);
    if (!r?.ok) return show(`could not fetch (${r?.status ?? "no connection"})`);
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.subarray(0, 4).toString() !== "%PDF") return show("the address did not return a PDF (the site may require a browser)");
    fs.writeFileSync(`${dir}/doc.pdf`, buf);
    const range = (args[1] || "1-15").split("-");
    const text = execFileSync("pdftotext", ["-f", range[0], "-l", range[1] || range[0], "-layout", `${dir}/doc.pdf`, "-"], { maxBuffer: 64e6 }).toString();
    fs.rmSync(dir, { recursive: true, force: true });
    show(text.trim() ? text.slice(0, Number(args[2] || 40000)) : "no text layer on these pages (a scanned document)");
  },
  async fishbase() {
    const [g, s] = q.split(" ");
    const r = await fetch(`https://www.fishbase.se/summary/${g}-${s}.html`, { headers: { "User-Agent": "citation-and-taxonomy-checker/1.0" } }).catch(() => null);
    if (!r?.ok) return show(`FishBase did not answer (${r?.status ?? "no connection"}); try https://www.fishbase.se/summary/${g}-${s}.html in a page fetch`);
    const t = strip((await r.text()).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, " "));
    show(t.slice(Math.max(0, t.indexOf("Classification / Names")), Math.max(0, t.indexOf("Classification / Names")) + 6000));
  },
};
if (!run[what]) console.log("usage: lookup.mjs gbif|iucn|inat|col|pubmed|epmc|fulltext|doi|wiki|wikisrc|ia|pdf|fishbase <query>");
else await run[what]();
