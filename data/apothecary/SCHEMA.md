# Apothecary remedy schema

The Apothecary is the library's materia medica: which plants (and fungi) people use as medicine, for what, how they are prepared, how strong the evidence is, and when not to use them. Each file in `data/apothecary/remedies/*.json` is a JSON array of remedies. `node scripts/build-apothecary.mjs` merges them into `data/apothecary.built.json`.

**This is reference, never prescription.** Record what traditions and regulators say, with sources. Never tell the reader to take something. Amounts are the amounts a named monograph or tradition records (e.g. "EMA monograph: 1.5–4 g dried root in 150 ml water, up to 3 times daily"), always attributed, never a bare instruction.

```jsonc
{
  "slug": "matricaria-chamomilla",          // kebab-case binomial; must equal the codex slug when the plant is in the codex
  "scientific": "Matricaria chamomilla",     // accepted name (POWO / iNaturalist)
  "synonyms": ["Chamomilla recutita", "Matricaria recutita"],   // names used in monographs and trials
  "common": "German chamomile",
  "otherNames": ["Babunah (Urdu/Hindi)", "Manzanilla (Spanish)", "Huang chun ju (Chinese)"],
  "family": "Asteraceae",
  "kingdom": "Plantae",                      // Plantae | Fungi | (rarely) Animalia / Chromista for e.g. honey-bee products, kelp
  "partsUsed": ["flower heads"],
  "summary": "2–3 sentences: what this remedy is and why it matters.",

  "actions": ["carminative", "anti-inflammatory", "mild sedative", "antispasmodic"],   // herbal actions, from the vocabulary below
  "systems": ["nervous", "digestive", "skin"],                                         // body systems, ids below

  // what it is used for, condition by condition, each with its own evidence grade
  "uses": [
    {
      "condition": "insomnia",              // id from data/apothecary/conditions.json (add new ids there)
      "evidence": "limited",                // strong | moderate | limited | traditional | against (good trials found no benefit)
      "summary": "One or two sentences on what the evidence shows, with the size of the effect when known.",
      "sources": [1, 3]                     // indexes into "sources"
    }
  ],

  // the same plant in each healing tradition, under its own name
  "traditions": [
    {
      "tradition": "Unani",                 // Ayurveda | Unani | Traditional Chinese Medicine | Kampo | Western herbalism | European folk medicine | Siddha | Tibetan | African traditional medicine | Indigenous North American | Andean / Amazonian | Mesoamerican | Middle Eastern | Southeast Asian (Jamu, Thai, Philippine…) | Pacific / Polynesian | Aboriginal Australian | Modern pharmacology
      "name": "Babunah",
      "uses": "What the tradition uses it for, in its own terms (e.g. temperament 'hot and dry in the first degree').",
      "text": "Named classical source if known (Ibn Sina, Canon of Medicine; Charaka Samhita; Shennong Bencao Jing)."
    }
  ],

  "preparations": [
    {
      "form": "infusion",                   // infusion | decoction | tincture | fluid extract | dry extract / capsule | powder | poultice | compress | infused oil | ointment / salve | essential oil | syrup | gargle / mouthwash | bath | inhalation | food | juice | fresh plant
      "how": "Practical, neutral description: pour 150 ml boiling water over 3 g of dried flowers, cover, steep 5–10 minutes.",
      "amount": "EMA monograph (2015): 1.5–4 g in 150 ml, 3–4 times daily.",   // always attributed; omit if no reliable source
      "for": ["indigestion", "insomnia"]    // optional condition ids
    }
  ],

  "compounds": [ { "name": "apigenin", "note": "flavone; binds benzodiazepine sites of GABA-A receptors in animal studies" } ],

  "evidence": "moderate",                   // overall: strong | moderate | limited | traditional

  // what official monographs say
  "regulatory": {
    "ema": "traditional",                   // well-established | traditional | none  (EMA HMPC community herbal monograph)
    "commissionE": "approved",              // approved | unapproved | none  (German Commission E)
    "who": true,                            // has a WHO monograph on selected medicinal plants
    "pharmacopoeia": ["Ph. Eur.", "USP"],
    "drug": "Optional: an approved medicine derived from it (e.g. 'Artemisinin, WHO first-line antimalarial')",
    "notes": ""
  },

  "safety": {
    "rating": "generally safe",             // generally safe | caution | significant risk | toxic  — the honest headline
    "pregnancy": "insufficient data",       // likely safe | insufficient data | avoid | contraindicated
    "breastfeeding": "insufficient data",
    "children": "EMA: not recommended under 12 without medical advice (lack of data).",
    "interactions": [ { "with": "warfarin", "effect": "Case reports of raised INR / bleeding.", "severity": "moderate" } ],   // severity: minor | moderate | major
    "contraindications": ["Allergy to plants of the daisy family (Asteraceae)"],
    "sideEffects": ["Allergic reactions, rarely anaphylaxis"],
    "toxicity": "Optional: which parts are poisonous, at what dose, and what poisoning looks like.",
    "lookalikes": "Optional: dangerous plants it is confused with when foraged."
  },

  "history": "2–4 sentences of history: a named text, physician, or episode.",
  "gerard": "optional Gerard Herball chapter id if he describes it",
  "sources": [                              // every claim above should trace to one of these
    { "title": "EMA/HMPC Community herbal monograph on Matricaria recutita L., flos (2015)", "url": "https://www.ema.europa.eu/..." },
    { "title": "NCCIH: Chamomile", "url": "https://www.nccih.nih.gov/health/chamomile" }
  ],
  "checked": "2026-10-23"                    // date the entry was fact-checked
}
```

## Vocabularies

**systems** (ids): `nervous` (sleep, anxiety, mood, pain), `digestive`, `respiratory`, `cardiovascular`, `skin`, `musculoskeletal`, `immune` (infection, fever, allergy), `urinary`, `reproductive` (menstrual, menopause, pregnancy, fertility, prostate), `endocrine` (blood sugar, thyroid), `liver`, `mouth-throat`, `eyes-ears`, `mind` (memory, cognition, focus), `whole-body` (fatigue, tonic, adaptogen).

**actions**: adaptogen, analgesic, anthelmintic, anti-inflammatory, antibacterial, antifungal, antiviral, antimalarial, antioxidant, antispasmodic, antiemetic, anxiolytic, astringent, bitter, carminative, cholagogue, demulcent, diaphoretic, diuretic, emmenagogue, emollient, expectorant, febrifuge, galactagogue, hepatoprotective, hypoglycaemic, hypotensive, immunomodulant, laxative, mild sedative, nervine, rubefacient, stimulant, styptic (stops bleeding), tonic, vulnerary (wound-healing), cardiotonic, antitussive, decongestant, antipruritic, uterotonic, psychoactive.

## Evidence grades
- **strong**: an approved medicine, or consistent good-quality systematic reviews / large RCTs.
- **moderate**: several RCTs with mostly positive results, or an EMA "well-established use" monograph.
- **limited**: small or few trials, mixed results, or mainly lab/animal work.
- **traditional**: long recorded use, essentially no clinical testing.
- **against**: good trials found no benefit (e.g. echinacea for preventing colds in some reviews) — say so plainly.

## Rules
1. Accuracy over completeness: omit a field rather than guess. Every evidence grade, amount, and interaction must come from a listed source (EMA, WHO monographs, Commission E, NCCIH, MSK About Herbs, Cochrane, NIH LiverTox, peer-reviewed reviews, classical texts for traditions).
2. Name the tradition for every traditional use; never universalise.
3. Toxic plants (foxglove, aconite, belladonna, comfrey internally, pennyroyal, ephedra…) are included for their history and their drugs, with `safety.rating` = `toxic` or `significant risk` and a plain statement that they are not for home use.
4. Interactions: always check anticoagulants, antiplatelets, SSRIs/MAOIs, immunosuppressants (ciclosporin, tacrolimus), oral contraceptives, antiretrovirals, digoxin, diabetes drugs, sedatives, and CYP3A4/P-gp substrates where relevant.
5. Endangered or over-harvested medicinal plants (goldenseal, American ginseng, Himalayan yew, sandalwood, jatamansi…) get a note on sustainable sourcing in `regulatory.notes` (CITES appendix if listed).
6. Neutral voice. No "boosts", "detoxes", "cures". Say what was measured.
