// Pulls a species' full Wikipedia article and returns the sections a naturalist's reference would want, verbatim.

export interface WikiSection {
  key: "description" | "ecology" | "food" | "medicine" | "toxicity" | "cultivation" | "culture" | "distribution";
  title: string; // our heading
  heading: string; // the article's own heading
  text: string;
}

// English and Spanish headings for the sections a reference would want
const KINDS: [WikiSection["key"], string, RegExp][] = [
  ["description", "Description", /^(description|morphology|appearance|characteristics|anatomy|descripci[oó]n|morfolog[ií]a|caracter[ií]sticas|anatom[ií]a)/i],
  ["distribution", "Range & habitat", /(distribution|habitat|range|distribuci[oó]n|h[aá]bitat|ecolog[ií]a y distribuci[oó]n)/i],
  ["ecology", "What it does", /(ecology|behaviou?r|reproduction|pollinat|life cycle|diet|feeding|symbio|interactions|ecolog[ií]a|comportamiento|reproducci[oó]n|polinizaci[oó]n|ciclo de vida|alimentaci[oó]n|dieta)/i],
  ["food", "At the table", /(culinary|food|cuisine|edib|nutrition|cooking|as food|uses|gastronom|culinari|cocina|aliment|comestib|nutrici|usos)/i],
  ["medicine", "In medicine", /(medic|pharmac|herbal|traditional|phytochem|therapeutic|medicin|farmacolog|propiedades|fitoqu[ií]mic|terap[eé]ut)/i],
  ["toxicity", "Toxicity", /(toxic|poison|venom|danger|toxicidad|veneno|t[oó]xic|peligro)/i],
  ["cultivation", "How it is grown", /(cultivat|horticult|growing|agricultur|propagat|husbandry|in gardens|cultivo|horticultur|propagaci[oó]n|agricultur|jardiner)/i],
  ["culture", "In human culture", /(culture|folklore|mytholog|history|symbolism|in religion|etymology|cultura|folclore|mitolog|historia|simbolog|religi[oó]n|etimolog)/i],
];

const MAX = 1400;
const trim = (t: string) => {
  const s = t.replace(/\n{2,}/g, "\n\n").trim();
  if (s.length <= MAX) return s;
  const cut = s.lastIndexOf(". ", MAX);
  return s.slice(0, cut > MAX * 0.6 ? cut + 1 : MAX) + " …";
};

// Wikimedia asks every client to say who it is and where to write
const UA = "NatureLibrary/1.0 (https://thenaturelibrary.org)";

/** One request to Wikipedia, asked once more after a short wait when it is busy (429), failing (5xx) or silent. Null when both tries fail. */
async function wikiGet(url: string, revalidate: number, ms: number): Promise<Response | null> {
  for (let i = 0; i < 2; i++) {
    if (i) await new Promise((res) => setTimeout(res, 1200));
    // the second try is kept short so a Wikipedia outage cannot hold a page for long
    const r = await fetch(url, { headers: { "User-Agent": UA }, next: { revalidate }, signal: AbortSignal.timeout(i ? Math.min(ms, 4000) : ms) }).catch(() => null);
    if (r && r.status !== 429 && r.status < 500) return r;
  }
  return null;
}

async function langTitle(enTitle: string, lang: string) {
  try {
    const r = await wikiGet(`https://en.wikipedia.org/w/api.php?action=query&prop=langlinks&lllang=${lang}&redirects=1&format=json&titles=${enTitle}`, 2592000, 6000);
    if (!r?.ok) return null;
    const ll = await r.json();
    const page = Object.values(ll.query?.pages ?? {})[0] as { langlinks?: { "*": string }[] } | undefined;
    const t = page?.langlinks?.[0]?.["*"];
    return t ? encodeURIComponent(t.replace(/ /g, "_")) : null;
  } catch {
    return null;
  }
}

export async function wikiSections(articleUrl?: string | null, lang = "en"): Promise<{ sections: WikiSection[]; url: string; title: string; lead: string } | null> {
  let title = articleUrl?.split("/wiki/")[1];
  if (!title) return null;
  let host = "en.wikipedia.org";
  if (lang !== "en") {
    const lt = await langTitle(title, lang);
    if (!lt) return null; // no article in this language: the page falls back to its English lead
    title = lt;
    host = `${lang}.wikipedia.org`;
  }
  const r = await wikiGet(`https://${host}/w/api.php?action=query&prop=extracts&explaintext=1&exsectionformat=wiki&redirects=1&format=json&titles=${title}`, 604800, 8000);
  if (!r?.ok) return null;
  const j = await r.json().catch(() => null);
  if (!j) return null;
  const page = Object.values(j.query?.pages ?? {})[0] as { extract?: string; title?: string } | undefined;
  if (!page?.extract) return null;
  // split on "== Heading ==" (any level)
  const parts = page.extract.split(/\n(={2,4})\s*(.+?)\s*\1\n/);
  const blocks: { heading: string; level: number; text: string }[] = [];
  for (let i = 1; i < parts.length; i += 3) blocks.push({ level: parts[i].length, heading: parts[i + 1], text: parts[i + 2] ?? "" });
  const out: WikiSection[] = [];
  const used = new Set<string>();
  for (const [key, label, re] of KINDS) {
    // gather the top match plus its subsections
    const idx = blocks.findIndex((b) => re.test(b.heading) && !used.has(b.heading) && b.text.trim().length > 80 && !/see also|references|further|external|v[eé]ase tambi[eé]n|referencias|bibliograf|enlaces externos/i.test(b.heading));
    if (idx < 0) continue;
    const b = blocks[idx];
    let text = b.text;
    for (let k = idx + 1; k < blocks.length && blocks[k].level > b.level; k++) {
      used.add(blocks[k].heading);
      if (blocks[k].text.trim().length > 60) text += `\n\n${blocks[k].heading}. ${blocks[k].text.trim()}`;
    }
    used.add(b.heading);
    if (out.some((o) => o.key === key)) continue;
    out.push({ key, title: label, heading: b.heading, text: trim(text) });
  }
  const lead = (parts[0] ?? "").trim().split(/\n+/).slice(0, 2).join("\n\n");
  return { sections: out, url: lang === "en" ? decodeURIComponent(articleUrl!) : `https://${host}/wiki/${title}`, title: page.title ?? title, lead: lead.length > 1600 ? lead.slice(0, lead.lastIndexOf(". ", 1600) + 1) : lead };
}

/** The lead of the same article on another-language Wikipedia, found through the English article's interlanguage link. */
export async function wikiSummaryIn(lang: string, enUrl?: string | null): Promise<{ extract: string; url: string } | null> {
  const title = enUrl?.split("/wiki/")[1];
  if (!title || lang === "en") return null;
  try {
    const lr = await wikiGet(`https://en.wikipedia.org/w/api.php?action=query&prop=langlinks&lllang=${lang}&redirects=1&format=json&titles=${title}`, 2592000, 6000);
    if (!lr?.ok) return null;
    const ll = await lr.json();
    const page = Object.values(ll.query?.pages ?? {})[0] as { langlinks?: { "*": string }[] } | undefined;
    const t = page?.langlinks?.[0]?.["*"];
    if (!t) return null;
    const sr = await wikiGet(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(t.replace(/ /g, "_"))}`, 2592000, 6000);
    const sum = sr?.ok ? await sr.json() : null;
    return sum?.extract ? { extract: sum.extract, url: sum.content_urls?.desktop?.page ?? `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(t)}` } : null;
  } catch {
    return null;
  }
}
