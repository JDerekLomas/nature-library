import built from "../../data/apothecary.built.json";
import conditionsData from "../../data/apothecary/conditions.json";

export type Evidence = "strong" | "moderate" | "limited" | "traditional" | "against";
export type Rating = "generally safe" | "caution" | "significant risk" | "toxic";

export interface Remedy {
  slug: string;
  scientific: string;
  synonyms?: string[];
  common: string;
  otherNames?: string[];
  family: string;
  kingdom: string;
  partsUsed: string[];
  summary: string;
  actions?: string[];
  systems: string[];
  uses: { condition: string; evidence: Evidence; summary: string; sources?: number[] }[];
  traditions?: { tradition: string; name?: string; uses: string; text?: string }[];
  preparations?: { form: string; how: string; amount?: string; for?: string[] }[];
  compounds?: { name: string; note?: string }[];
  evidence: Exclude<Evidence, "against">;
  regulatory?: { ema?: string; commissionE?: string; who?: boolean; pharmacopoeia?: string[]; drug?: string; notes?: string };
  safety: {
    rating: Rating;
    pregnancy?: string;
    breastfeeding?: string;
    children?: string;
    interactions?: { with: string; effect: string; severity: "minor" | "moderate" | "major" }[];
    contraindications?: string[];
    sideEffects?: string[];
    toxicity?: string;
    lookalikes?: string;
  };
  history?: string;
  gerard?: string;
  sources: { title: string; url: string }[];
  checked?: string;
  inCodex: boolean;
  img?: string;
  imgCredit?: string;
  inatId?: number;
}

export interface Condition {
  id: string;
  name: string;
  system: string;
  redFlags: string;
}

export const REMEDIES = built as unknown as Remedy[];
export const CONDITIONS = conditionsData as Condition[];
const bySlug = new Map(REMEDIES.map((r) => [r.slug, r]));
const condById = new Map(CONDITIONS.map((c) => [c.id, c]));
export const getRemedy = (slug: string) => bySlug.get(slug);
export const getCondition = (id: string) => condById.get(id);

// Genus and species, lower case; "Mentha × piperita" keeps its cross. Authors and varieties are left off.
const sciKey = (name: string) => {
  const w = name.toLowerCase().replace(/×\s*/g, "x ").trim().split(/\s+/);
  return w.length < 2 ? "" : w.slice(0, w[1] === "x" ? 3 : 2).join(" ");
};
const bySci = new Map<string, Remedy>();
const byInat = new Map<number, Remedy>();
{
  const put = (k: string, r: Remedy) => {
    if (!k) return;
    if (!bySci.has(k)) bySci.set(k, r);
    // catalogues write hybrids without the cross: Mentha piperita
    const plain = k.replace(/ x /, " ");
    if (plain !== k && !bySci.has(plain)) bySci.set(plain, r);
  };
  for (const r of REMEDIES) {
    put(sciKey(r.scientific), r);
    if (r.inatId) byInat.set(r.inatId, r);
  }
  // a synonym counts only when it points at one remedy and is nobody's accepted name
  const syn = new Map<string, Remedy | null>();
  for (const r of REMEDIES)
    for (const s of r.synonyms ?? []) {
      const k = sciKey(s);
      if (!k || bySci.has(k)) continue;
      const had = syn.get(k);
      syn.set(k, had === undefined || had === r ? r : null);
    }
  for (const [k, r] of syn) if (r) put(k, r);
}
/** The remedy made from this species, found by its iNaturalist id or its scientific name (species rank or below). */
export const remedyFor = (scientific?: string, inatId?: number): Remedy | undefined => (inatId ? byInat.get(inatId) : undefined) ?? (scientific ? bySci.get(sciKey(scientific)) : undefined);

export const SYSTEMS = ["nervous", "mind", "digestive", "liver", "respiratory", "mouth-throat", "immune", "skin", "musculoskeletal", "cardiovascular", "endocrine", "urinary", "reproductive", "eyes-ears", "whole-body"] as const;

export const EVIDENCE_ORDER: Evidence[] = ["strong", "moderate", "limited", "traditional", "against"];
export const EVIDENCE_TONE: Record<Evidence, string> = {
  strong: "var(--moss)", moderate: "var(--leaf)", limited: "var(--ochre)", traditional: "var(--ink-2)", against: "var(--stamp)",
};
export const RATING_TONE: Record<Rating, string> = {
  "generally safe": "var(--moss)", caution: "var(--ochre)", "significant risk": "var(--rust)", toxic: "var(--stamp)",
};

/** Remedies used for a condition, strongest evidence first. */
export function remediesFor(condition: string) {
  return REMEDIES.flatMap((r) => r.uses.filter((u) => u.condition === condition).map((u) => ({ r, u }))).sort(
    (a, b) => EVIDENCE_ORDER.indexOf(a.u.evidence) - EVIDENCE_ORDER.indexOf(b.u.evidence) || a.r.common.localeCompare(b.r.common)
  );
}

export const conditionsIn = (system: string) => CONDITIONS.filter((c) => c.system === system);
export const countFor = (condition: string) => REMEDIES.reduce((n, r) => n + (r.uses.some((u) => u.condition === condition) ? 1 : 0), 0);

/** Normalised traditions for browsing ("Ayurveda / Unani" counts for both). */
export const TRADITION_FAMILIES = [
  "Ayurveda", "Unani", "Siddha", "Traditional Chinese Medicine", "Kampo", "Korean medicine", "Tibetan", "Western herbalism", "European folk medicine", "Ancient Greek medicine",
  "African traditional medicine", "Indigenous North American", "Andean / Amazonian", "Mesoamerican", "Middle Eastern", "Southeast Asian", "Pacific / Polynesian", "Aboriginal Australian", "Modern pharmacology",
];
export function traditionFamily(t: string) {
  const s = t.toLowerCase();
  const hits = TRADITION_FAMILIES.filter((f) => {
    const k = f.toLowerCase();
    if (k === "traditional chinese medicine") return /chinese|tcm/.test(s);
    if (k === "western herbalism") return /western|eclectic|physiomedical|phytotherapy/.test(s);
    if (k === "european folk medicine") return /europe|british|german|russian|nordic|celtic|mediterranean/.test(s) && !/phytotherapy/.test(s);
    if (k === "ancient greek medicine") return /greek|roman|dioscorides|galen|hippocrat/.test(s);
    if (k === "african traditional medicine") return /africa|egypt|ethiopia|zulu|yoruba|khoi|san /.test(s);
    if (k === "indigenous north american") return /north american|cherokee|ojibwe|lakota|navajo|native american|first nations/.test(s);
    if (k === "andean / amazonian") return /andean|amazon|quechua|aymara|inca|peru|bolivia|brazil/.test(s);
    if (k === "mesoamerican") return /mesoamerica|aztec|maya|mexic|nahua/.test(s);
    if (k === "middle eastern") return /arab|persian|middle east|islamic|prophetic|bedouin/.test(s);
    if (k === "korean medicine") return /korean/.test(s);
    if (k === "southeast asian") return /southeast asia|jamu|thai|philippine|filipino|malay|indonesia|vietnam/.test(s);
    if (k === "modern pharmacology") return /modern|pharmacolog|clinical|biomedical|drug/.test(s);
    return s.includes(k.split(" ")[0]);
  });
  return hits;
}

/** Every drug or drug class mentioned in an interaction, with the remedies that interact with it. */
export function interactionIndex() {
  const m = new Map<string, { r: Remedy; effect: string; severity: string }[]>();
  for (const r of REMEDIES)
    for (const x of r.safety.interactions ?? []) {
      const k = x.with.toLowerCase().trim();
      m.set(k, [...(m.get(k) ?? []), { r, effect: x.effect, severity: x.severity }]);
    }
  return m;
}

export const slugTradition = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
