# The Nature Library

**Live:** https://thenaturelibrary.org

A library of living things, built as a sister to the [Source Library](https://sourcelibrary.org). Every catalogued species on Earth has a page. A hand-edited codex goes deep on the ones people most need. Each living thing is set beside the herbals and bestiaries that first tried to name it.

## Rooms

| Room | Path | What it does |
|---|---|---|
| Atlas | `/atlas` | An engraved globe of GBIF occurrence density for all life or one group: gold for records on land, blue for records at sea. Search a country, province, city or village, paste coordinates, or tap anywhere, and get the species recorded there. Countries and provinces use their official boundaries. A point at sea is named from the Marine Regions gazetteer and lists what ocean surveys have recorded around it (OBIS), since naturalists' photographs stop near the shore (`src/lib/sea.ts`). Every view has a shareable URL. |
| Migrations | `/migrations` | Where animals go through the year. The opening globe places every tagged animal the library holds where it was on each day of the year. Each species page (`/migrations/<genus-species>`) shows GBIF records month by month, a chart of where each month's records fall by latitude, and the journeys of tagged animals with the study they come from. Nothing is drawn by hand: points are records, lines are fixes. The register (`data/migrations/register.json`, about 5,400 species) holds every species an open dataset lists as migratory, with the dataset that says so; a tracked species is shown if the register lists it or its tagged animals were at some point 500 km apart (`src/lib/migrations.ts`). |
| Wheel | `/wheel` | The tree of life as a sunburst, live from iNaturalist's taxonomy. |
| Catalogue of All Life | `/catalogue` | The GBIF Backbone Taxonomy, millions of names, browsable from the kingdoms down, plus every species ever recorded in each country. |
| Shelves | `/shelves` | The codex by use: medicine cabinet, orchard, granary, poison garden, pollinators, venom cabinet and more. |
| Bestiary & Aviary | `/bestiary`, `/aviary` | Animals by class. The birding room has field marks, written and recorded songs, look-alikes, where and when to look, and the birds recorded near you this month. |
| Plates | `/plates` | About 32,000 historical woodcuts and engravings from the Source Library. |
| Herball Room | `/herball` | John Gerard's *Herball* (1597), chapter by chapter, in his own spelling beside the printed page. |
| Identify | `/identify` | Photo identification with BioCLIP, run entirely in the visitor's browser. No API key is needed and the photo never leaves the device. |
| Garden Planner | `/grow` | Reads ten years of local weather (Open-Meteo ERA5) to find your hardiness zone, then lists the codex plants you can grow. |
| Corrections | `/about/corrections` | Every statement changed when the codex was fact-checked, with its source. |

Every field room (Aviary, Aquarium, Bestiary, Herbarium) has an "around a place" panel: search a town, reef, reserve or dive site, use the device's position or pin a map, and see the species recorded there, group by group (`src/components/near`, `src/lib/near.ts`, `src/lib/places.ts`). The same panel sits inside the dive log and the birding outing, where a tap adds the species to the entry.

## Field journal, offline and the phone app

The signed-in area (`/me`) keeps a journal of sightings, birding outings, a dive log and a garden (Supabase; schema in `supabase/schema.sql`, later changes in `supabase/00N_*.sql`).

- **Installable.** The site is a web app (`src/app/manifest.ts`, `public/sw.js`): on an iPhone, Safari → Share → Add to Home Screen. Sign in there with the code from the email (a link would open in Safari, which does not share its storage with the home-screen app).
- **iPhone app.** `ios-app/` holds the native shell for the App Store (Capacitor); see its README. Its screens are this site's, including the tab bar shown in app mode (`src/components/offline/AppBar.tsx`).
- **Works with no signal.** Entries are written with an id made on the device and go through an outbox (`src/lib/offline/outbox.ts`): sent at once when there is a connection, otherwise kept in IndexedDB and sent on the next launch or when the connection returns. Retries cannot duplicate an entry.
- **Field packs.** `/me/offline` downloads the species lists for a place, with pictures, so the guides and the species picker work offline.
- **Maps.** Leaflet with OpenStreetMap tiles (set `NEXT_PUBLIC_MAP_TILES` and `NEXT_PUBLIC_MAP_ATTRIBUTION` to use another provider). Tiles are kept as they are viewed; OpenStreetMap does not allow bulk downloads, so with no signal the map falls back to coastlines the site carries itself (`public/offline/land-50m.json`).
- **Sign-in emails.** Templates are in `supabase/templates`; `supabase/config.toml` declares them and the (commented) custom SMTP sender. Preview with `supabase config diff`, apply with `supabase config push`. The Supabase project is shared with other sites, so its email templates are too.
- **Google sign-in** uses Google's own button on the site when `NEXT_PUBLIC_GOOGLE_CLIENT_ID` is set (and the site's origins are listed under "Authorized JavaScript origins" for that client); otherwise the redirect flow.

## The Nature Library School

`/school` is a nature curriculum from Kindergarten to Grade 12 (13 years, 156 lesson plans, 25 field methods) and a portal for the schools that use it.

- **Curriculum.** `data/school/framework.json` (strands, age bands, each year's theme), `data/school/methods.json` (the observation toolkit) and one file per year in `data/school/grades/`. The format and the writing rules are in `data/school/SCHEMA.md`. `node scripts/build-school.mjs` validates every lesson (structure, links into the library, safety and season wording) and writes `data/school.built.json`, which the pages read.
- **Place-neutral.** Lessons name no fixed species. Each lesson page lists what is recorded around the school from the same location panel the rooms use, so the curriculum works in any country.
- **Portal** (`/school/portal`, `src/components/school`). A teacher registers an institution, creates classes, keeps each class's journal and ticks off lessons. Younger pupils have no accounts and appear only as labels the teacher types; older students can join a class with its code. Tables and access rules are in `supabase/004_school.sql`.
- **Testing the access rules.** The SQL files can be run in a local Postgres (PGlite) with stand-ins for Supabase's `auth` and `storage` schemas and exercised as different users; that is how the row-level-security rules were checked before being applied.

Species pages:

- `/species/[slug]`: hand-edited codex sheets (~790).
- `/taxon/[id]`: any iNaturalist taxon, assembled live with its Wikipedia sections, sounds, records and old books.
- `/gbif/[key]`: any GBIF backbone name, including species never photographed.

## How it's built

- **Next.js 16** (App Router), Tailwind 4, d3-geo canvas globes, deployed on Vercel.
- **Data sources** (all open; attribution is shown on every page): iNaturalist, GBIF, Wikipedia, Wikimedia Commons, Wikidata, the Source Library, the Internet Archive, the Biodiversity Heritage Library, Open-Meteo, and Photon/OpenStreetMap.
- **Identification:** the [BioCLIP](https://imageomics.github.io/bioclip/) image encoder, int8 ONNX ([NaturDex conversion](https://huggingface.co/Virien/naturdex-bioclip-onnx)), running on onnxruntime-web 1.30. Species text embeddings are precomputed with the [Trail Bingo](https://huggingface.co/jsteinshouer/trail-bingo-bioclip-onnx) text encoder:
  - a core file of the 10,000 most-recorded species, plus the codex;
  - per-group files with the next ~70,000, loaded only when a photo looks like that group.

## Data pipeline

```bash
npm install
node scripts/pull-sourcelibrary.mjs      # Source Library natural-history illustrations → data/raw (resumable)
node scripts/pull-gerard.mjs 520         # transcribed pages of Gerard's Herball → chapters
node scripts/enrich-commons.mjs          # seed & fruit photographs from Wikimedia Commons
npm run data                             # merge codex, enrich (iNat/GBIF/Wikipedia), match plates → data/*.json

# the Migrations room (each step keeps what it has; sources and rules in data/migrations/README.md and scripts/tracks/README.md)
node scripts/migrations/build-register.mjs   # every species an open dataset lists as migratory → data/migrations/register.json
#   journeys of tagged animals from open tracking studies: see scripts/tracks/README.md → public/migrations/tracks/<slug>.json
node scripts/migrations/link-tracks.mjs      # tracked species the register lists under another name → data/migrations/track-links.json
node scripts/migrations/faces.mjs --check    # a credited, openly licensed picture for every species in the room (iNaturalist, Wikimedia Commons, GBIF) → data/migrations/faces.json
node scripts/migrations/build-overview.mjs   # all tracked animals by day of the year → public/migrations/overview.json

# identifier label embeddings (separate tool; downloads ~230 MB of models)
cd tools/identify && npm install
node fetch-labels.mjs 20 && node embed-labels.mjs                               # core tier
node fetch-labels-ext.mjs && node resolve-parents.mjs && node embed-ext.mjs     # per-group tier
```

The hand-edited entries live in `data/codex/*.json` (schema in `data/SCHEMA.md`). The links from codex species to Gerard's chapters are hand-checked in `data/gerard-concordance.json`. Fact-check logs are in `data/factcheck/`.

## Fact-checking

The library's hand-written text is checked in three passes, and a ledger records which records have been through them.

1. **By program**, over every record (`scripts/audit/`):
   - `names.mjs`: each scientific name, family and Red List category against GBIF, iNaturalist and the IUCN checklist.
   - `sources.mjs`: each source cited in the Apothecary, looked up in PubMed, Europe PMC, Crossref or GBIF to confirm it exists and is the work cited.
   - `consistency.mjs`: the library's statements against one another (a codex sheet and its remedy, a rating and the text under it, English and Spanish).
2. **By the naturalist** (`.claude/agents/naturalist.md`), a research agent that reads every statement in a record and checks it against primary sources, starting from the program's flags. It proposes changes; it does not make them.
3. **By a second naturalist**, who sees the proposed changes, tries to refute each from sources of their own, and spot-checks what the first one passed.

```bash
node scripts/audit/names.mjs && node scripts/audit/sources.mjs && node scripts/audit/consistency.mjs
node scripts/audit/ledger.mjs status                       # what has been checked, what has not
node scripts/audit/ledger.mjs next --kind remedy --n 6     # hand out a batch → data/factcheck/audit/packets/<batch>.json
#   the naturalist researches the packet        → data/factcheck/audit/batches/<batch>.findings.json
#   a second naturalist verifies the findings   → data/factcheck/audit/batches/<batch>.verify.json
node scripts/audit/ledger.mjs apply <batch>                # make the changes that survived; write the public log
```

`apply` changes the English and Spanish files together, refuses any change whose quoted text no longer matches the file, leaves renames and removals for a person, and regenerates `data/factcheck/naturalist-*.md`, which `/about/corrections` publishes. `data/factcheck/ledger.json` keeps a fingerprint of each record as it was checked, so a record edited afterwards goes back in the queue.

## Run locally

```bash
npm install
npm run dev
```

Optional: set `ANTHROPIC_API_KEY` in `.env.local`. This adds an AI "second opinion" on the Identify desk and structured field notes on open-stacks pages. Everything else works without it.

## Licences and attribution

The site's text and data come from sources with their own licences:

- iNaturalist photos: per-photo CC licences, and only openly licensed photos are used.
- Wikipedia text: CC BY-SA 4.0.
- Source Library transcriptions and images: CC BY-SA 4.0, with public-domain originals.
- GBIF-mediated data: per dataset.
- OBIS (ocean survey records in the Atlas): per dataset, read live from api.obis.org. Sea names: Marine Regions (Flanders Marine Institute), CC BY.
- Animal tracking data (Migrations): each species file names its study, authors, DOI and licence (CC0, CC BY or CC BY-NC).
- The register of migratory species: AVONET, FishBase and the other sources listed in `data/migrations/README.md`, each under its own licence.
- Pictures in the Migrations room: iNaturalist photographs, Wikimedia Commons images and GBIF occurrence images, each under an open licence and credited on the species' page.
- BioCLIP: MIT.

Each page credits its sources. Medicinal and edibility content is historical and educational, not advice.

---

Powered by [Source Library](https://sourcelibrary.org) and [Wisdom Frontiers](https://wisdom-frontiers.com/).
