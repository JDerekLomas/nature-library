import type { MetadataRoute } from "next";
import { CODEX, GERARD } from "@/lib/codex";
import { SHELVES } from "@/lib/shelves";
import { EXHIBITIONS } from "@/lib/exhibitions";
import { COUNTRY_CODES } from "@/lib/countries";
import { birdFamilies } from "@/lib/birds";
import { ALL_LESSONS, GRADES } from "@/lib/school";
import { REMEDIES, CONDITIONS } from "@/lib/apothecary";
import { allSlugs } from "@/lib/migrations";

const BASE = process.env.NEXT_PUBLIC_SITE_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

export default function sitemap(): MetadataRoute.Sitemap {
  // every page in English, with its Spanish twin declared as an alternate
  const u = (p: string, priority = 0.5): MetadataRoute.Sitemap[number] => ({
    url: `${BASE}${p}`,
    priority,
    alternates: { languages: { en: `${BASE}${p}`, es: `${BASE}/es${p === "/" ? "" : p}` } },
  });
  const rooms = ["/", "/atlas", "/migrations", "/wheel", "/catalogue", "/shelves", "/bestiary", "/aviary", "/plates", "/herball", "/identify", "/col", "/checklists", "/checklists/fishes", "/checklists/mammals", "/checklists/reptiles", "/checklists/amphibians", "/herbarium", "/aquarium", "/apothecary", "/aviary/checklist", "/grow", "/exhibitions", "/about", "/about/privacy", "/school", "/school/toolkit", "/school/safety", "/school/standards", "/school/review"].map((p) => u(p, 0.9));
  // The open stacks (/taxon/<id>, about 10,000 of them) are left out on purpose. Each is assembled from iNaturalist
  // when first asked for, and the library's server shares one iNaturalist allowance among every reader: listing
  // them here sent crawlers to spend it, and readers then met "a source did not answer". Crawlers still reach
  // those pages by following links; they are no longer handed the whole list at once.
  return [
    ...rooms,
    ...CODEX.map((e) => u(`/species/${e.slug}`, 0.8)),
    ...SHELVES.map((s) => u(`/shelves/${s.id}`, 0.6)),
    ...EXHIBITIONS.map((x) => u(`/exhibitions/${x.slug}`, 0.6)),
    ...GERARD.map((c) => u(`/herball/${c.id}`, 0.5)),
    ...COUNTRY_CODES.map((c) => u(`/catalogue/country/${c.toLowerCase()}`, 0.5)),
    ...birdFamilies("en").map((f) => u(`/aviary/checklist/${f.slug}`, 0.5)),
    ...GRADES.map((g) => u(`/school/grade/${g.id}`, 0.7)),
    ...ALL_LESSONS.map((x) => u(`/school/lesson/${x.lesson.slug}`, 0.6)),
    ...REMEDIES.map((r) => u(`/apothecary/${r.slug}`, 0.6)),
    ...CONDITIONS.map((c) => u(`/apothecary/condition/${c.id}`, 0.5)),
    ...allSlugs().map((slug) => u(`/migrations/${slug}`, 0.5)),
  ];
}
