# Migrations register

`register.json` lists every animal species that an open dataset attests as migratory: 5,930 species, built 2026-12-29. A species is here only because a file we downloaded lists it. Nothing was added from memory.

`register-notes.json` holds the working notes: names that were folded together, names GBIF could not place, and what each source left out. The site does not need it to show the register.

## Rebuild

From the project root (Node 20+, python3 with pandas, pyarrow and openpyxl, as `scripts/checklists/` already needs, and poppler's `pdftotext`):

```
node scripts/migrations/build-register.mjs
node scripts/migrations/verify.mjs
```

`build-register.mjs` runs the whole chain: `fetch.mjs` (downloads into `data/raw/migrations/`, about 70 MB, skipped when the files are there), `prep.py` (reads the raw files into `data/raw/migrations/work/records.jsonl`), then matches names to GBIF and merges. GBIF answers are cached in `data/raw/migrations/gbif-match-cache.jsonl` and `gbif-vernacular-cache.jsonl`, so a rerun takes under a minute; a first run takes about 25 minutes at 8 requests a second.

Flags: `--offline` (no downloads, no prep, cache only), `--force-fetch` (download again), `--no-vernacular` (leave out the GBIF common names). `prep.py` converts one `.doc` table with macOS `textutil` and two PDF supplements (Zhou et al., Dunn et al.) with `pdftotext -layout`; each converted text is kept beside its file. Set `MIGRATIONS_UA` to send requests under another client name.

## What counts as migratory, source by source

Files fetched 2026-12-12; the last four sources in the table were added and fetched 2026-12-29. "Species" is the number of register entries that cite the source.

| Key | Source | Licence | Species | Rule |
|---|---|---|---|---|
| `avonet` | AVONET, BirdLife taxonomy sheet. Tobias et al. 2022, Ecology Letters. [doi:10.6084/m9.figshare.16586228](https://doi.org/10.6084/m9.figshare.16586228) | CC BY 4.0 | 2,182 | `Migration` = 3 gives kind `full`, 2 gives `partial`. 1 (sedentary, 8,804 species) and NA (23) are left out. |
| `fishbase` | FishBase 25.04 species table, from the rfishbase snapshots at [huggingface.co/datasets/cboettig/fishbase](https://huggingface.co/datasets/cboettig/fishbase) | CC BY-NC 4.0 | 2,040 | `AnaCat` filled and not `non-migratory` or `unknown`. The value is the kind. Four species marked with a question mark are left out. |
| `gnanadesikan2017` | Gnanadesikan, Pearse & Shaw 2017, Ecology and Evolution. Data [doi:10.5061/dryad.78v5j](https://doi.org/10.5061/dryad.78v5j), fetched from its Zenodo copy (record 4950530) | CC0 | 234 | `Movement` = M. Kinds from `Migratory type`: B `breeding`, R `refuge`, T `tracking`. |
| `soriano2020` | Soriano-Redondo et al. 2020, Nature Communications, source data. [doi:10.1038/s41467-020-19256-0](https://doi.org/10.1038/s41467-020-19256-0) | CC BY 4.0 | 71 | Mammal rows with `Mig_bi` = 1. Its bird rows are not used. |
| `bisson2009` | Bisson, Safi & Holland 2009, PLoS ONE, Table S1. [doi:10.1371/journal.pone.0007504](https://doi.org/10.1371/journal.pone.0007504) | CC BY | 23 | Vesper bats with `Migration` = 1 (`regional`) or 2 (`long-distance`). 293 coded 0 are left out. |
| `sealifebase` | SeaLifeBase 25.04 species table, same snapshots as FishBase | CC BY-NC 4.0 | 33 | Same rule as FishBase. Whales, seals, a turtle, a crocodile, squids, crabs and prawns. |
| `hedlund2026` | Hedlund et al. 2026, Biological Reviews, data set S2. [doi:10.1002/brv.70170](https://doi.org/10.1002/brv.70170) | CC BY | 100 | Dragonflies and damselflies with status `Migrant`. The 85 marked `Possible migrant` are left out. Kinds `multigenerational` and `altitudinal` from the sheet's flags. |
| `hawkes2025` | Hawkes, Menz & Wotton 2025, Biological Reviews, Table S3. [doi:10.1111/brv.70017](https://doi.org/10.1111/brv.70017) | CC BY | 438 | Flies named to species under "Known migratory species". 147 rows that give only a genus, "sp." or "Unknown" are left out. |
| `chowdhury2023` | Chowdhury 2023, Seasonal suitability maps of migratory butterflies, Zenodo. [doi:10.5281/zenodo.10029917](https://doi.org/10.5281/zenodo.10029917) | CC BY 4.0 | 426 | Every butterfly that has a seasonal map in the archive. Only the archive's file list is read. |
| `li2026` | Li, Liang, Chan, Xie, Clarke & Chowdhury 2026, Data for: Migratory butterflies and their non-migratory congeners (version 4), Zenodo. [doi:10.5281/zenodo.25508827](https://doi.org/10.5281/zenodo.25508827) | CC BY 4.0 | 485 | Rows of `species_table_all.csv` with `role` = `migratory`: the butterflies listed as migrants in Chowdhury et al. 2021 that the study could use. The 1,406 rows with role `non-migratory` (their congeners) are left out. 75 of the 485 were new to the register. |
| `zhou2023` | Zhou et al. 2023, Science Advances, supplementary Table S1. [doi:10.1126/sciadv.ade9341](https://doi.org/10.1126/sciadv.ade9341) | CC BY-NC 4.0 | 97 | All 98 species of the table, which the paper heads "migratory" herbivores and natural enemies: insects taken in a high-altitude searchlight trap on Beihuang island in the Bohai Strait, 2003 to 2020. Moths (63), beetles, bugs, a locust, crickets, lacewings. Three subspecies are entered as their species. Nothing is left out. |
| `dunn2019` | Dunn et al. 2019, Proceedings of the Royal Society B, supplement Appendix 2 (MiCO species list). [doi:10.1098/rspb.2019.1472](https://doi.org/10.1098/rspb.2019.1472), supplement [doi:10.6084/m9.figshare.9786278](https://doi.org/10.6084/m9.figshare.9786278) | CC BY 4.0 | 541 | Every row of the marine mammal (99), sea turtle (7) and fish (439) lists, which the paper calls its "list of migratory megavertebrate species". One fish FishBase marks `non-migratory` (*Cetengraulis mysticetus*) is left out. The 346 seabird rows are not used. Only the family and scientific name are read; the table's CMS and Red List columns are not. |
| `trochet2014` | Trochet et al. 2014, Biodiversity Data Journal, supplementary material 1. [doi:10.3897/BDJ.2.e4123](https://doi.org/10.3897/BDJ.2.e4123) | CC BY 4.0 | 36 | Amphibians for which the database records a migration: `Migration stage adult` or `Migration stage during breeding season` is 1, or a mean, maximum or minimal migration distance is given. 49 of its 86 species have all five fields data deficient or 0 and are left out. |

By group: birds 2,182, fishes 2,276, insects 1,133, mammals 287, amphibians 36, reptiles 8, other 8 (squids, cuttlefish, an octopus, a crab, prawns).

Insects by kind of animal: butterflies 501, flies 438, dragonflies and damselflies 101, moths 63, beetles 11, bugs 8, locust and crickets 6, lacewings 3, wasps 2.

Three notes on the sources added 2026-12-29:

- **Dunn et al.** assembled their list from Lascelles et al. 2014, a CMS report on migratory sharks, fishes managed by regional fisheries bodies, the US Migratory Bird Treaty Act and BirdLife International. It is a policy list ("species to be evaluated"), wider than a biologist's list: it holds 23 dogfishes of the genus *Squalus* and 19 anchovies of the genus *Anchoa*. The file does not say which row came from which origin. Its seabird list is left out because birds rest on AVONET, which codes every species: 310 of the 346 seabirds are already here as AVONET migrants, 22 are coded sedentary by AVONET (Lava Gull among them), and 14 are spelt differently.
- **Trochet et al.** record the seasonal journey between land and breeding water, measured in metres to a few kilometres (the longest in the file is 15 km). It is migration as herpetologists use the word, not long-distance travel.
- **Zhou et al.** is one trap on one island. Its 98 species are the ones that paper calls migratory, not a world list of migratory moths.

## How the entries are put together

**One entry per species.** Each source name is matched to the GBIF backbone (`species/match`, `strict=true`, with the class as a hint). A match counts when it is exact, or fuzzy with GBIF confidence 95 or more, at species rank and in the right class. Names that fail get a second try without `strict`, kept only if the result is within two letter edits of the source spelling; this corrects misspelt genera in the review tables (28 names, listed in the notes under `matched_on_second_pass`).

**Synonyms.** When GBIF calls a name a synonym, `gbif` is the key of the accepted species (`speciesKey`). GBIF's `acceptedUsageKey` is not used directly because it sometimes points at a nominate subspecies.

**Which name is shown.** Birds keep the AVONET (BirdLife) name and fishes the FishBase name. A fish that only Dunn et al. list keeps their spelling and the FishBase order and family when FishBase has that name; otherwise it is shown under GBIF's accepted name (*Dasyatis sabina* as *Hypanus sabinus*). Mammals, reptiles, insects and the rest are shown under GBIF's accepted name, with GBIF's order and family, because their sources date from 2009 to 2026 and spell and place species differently. The notes file lists every entry whose source names differ from the name shown (`folded`).

**Two checklist species, one GBIF species.** In 50 cases AVONET or FishBase counts two or three species where GBIF counts one (Northern Harrier and Hen Harrier, for example). Both stay in the register. The one GBIF accepts keeps the key; the other has `gbif: null`. No key is used twice. This applies only to the two checklists: two names from any other source that GBIF counts as one species are folded into one entry.


**Kinds.** `kinds` joins what the sources say, in a fixed order. It is empty for 1,403 entries whose only sources say "migratory" and nothing more (the fly, butterfly and Bohai insect lists, Dunn et al., Trochet et al., Soriano-Redondo, mammals of unknown type). The four sources added 2026-12-29 give no kind, so no kind was added.

**Sort order.** By group in the order birds, mammals, fishes, reptiles, amphibians, insects, other; then by scientific name.

## Common names

`nameSources` in `register.json` credits where names come from. They are not evidence of migration and never appear in `src`.

- Birds: IOC World Bird List v15.2 multilingual sheet (CC BY 3.0), matched on the scientific name, then on the name another world list uses for the same IOC species (IOC's own comparison sheet). What is left falls back to the eBird/Clements names in `data/birds.json`.
- Fishes and marine animals: FishBase and SeaLifeBase. English is `FBname`. Spanish is one name from the common-names table: the preferred name, else the FAO name, else the AFS name, else the best-ranked vernacular, with ties going to Spain.
- Mammals: English from the Mammal Diversity Database (`data/checklists/mammals.json`), else the IUCN name carried in Gnanadesikan et al.
- Reptiles: SeaLifeBase, else the Catalogue of Life names in `data/checklists/reptiles.json`.
- Amphibians: the Catalogue of Life names in `data/checklists/amphibians.json` (few species have one), else GBIF.
- The common-name column of Dunn et al. is not read.
- Where none of these has a name, the name most GBIF source checklists agree on (GBIF vernacular names, English and Spanish). This supplies 1,025 English and 608 Spanish names, mostly insects, amphibians and Spanish mammal names. They are uneven in spelling and capitalisation. `register-notes.json` lists the entries under `names_from_gbif` so they can be hidden or checked.

English names: 5,287 of 5,930. Spanish names: 3,936.

## Licences that restrict use

- **FishBase, SeaLifeBase and Zhou et al. 2023** are CC BY-NC: fine for a free nonprofit library, not for commercial reuse.

## Known gaps

- **Amphibians.** 36 species, all from one database of European amphibians. No open dataset flagging amphibian migration outside Europe was found.
- **Reptiles.** The seven sea turtles (Dunn et al.) and the estuarine crocodile (SeaLifeBase). No open list of other migratory reptiles was found. ReptTraits (2024) has no migration field.
- **Insects.** Butterflies (501), flies (438) and dragonflies (101) rest on world reviews. Moths, beetles, bugs, locusts and lacewings rest on one East Asian trap series (Zhou et al.), so migrants of other regions are absent: the desert locust and the bogong moth are not here. No open world list of migratory moths or locusts was found.
- **Butterflies.** Chowdhury et al. 2021 (Biological Reviews, Table S1) list 568 species. The article is under Wiley's terms, not an open licence, so its table is not used. The two Zenodo datasets by its authors together give 501 of them.
- **Mammals.** Gnanadesikan et al. could classify 1,062 of 5,420 mammals; the other 4,358 were data deficient or unclear, so absence here is not evidence of staying put. One of their 235 migrants (*Camelus ferus*) has no GBIF species match; *Miniopterus oceanensis* is folded into *M. schreibersii*. Bats beyond vesper bats come only from Gnanadesikan et al.; no open review table of migratory bats was found.
- **Marine animals.** Dunn et al. is a list drawn up for policy, see above. Its seabirds are not used.
- **Birds.** AVONET codes some well-known migrants as sedentary (Purple Martin, Brown Pelican), so they are absent. House Sparrow is coded 1 (sedentary) in AVONET's BirdLife sheet and is absent.
- **Fishes.** FishBase fills `AnaCat` for 4,045 of 36,132 species; the rest are blank, not known residents. Dunn et al. add 236 fishes that FishBase does not mark as migratory.
- **Names folded by GBIF.** Names are matched without their authors. Zhou et al.'s *Agrotis praecox* Linnaeus is matched to a name GBIF files under *Agrotis segetum*, which may be a different moth of the same name; it is folded there and has no entry of its own. *Pelophylax esculentus* (a hybrid frog) is folded into *P. lessonae*, the Guadalupe fur seal into the Juan Fernández fur seal. All are in the notes under `folded`.
- **No GBIF key:** 117 entries: 61 have no confident match (new fish genera, misspelt names in the fly table, eleven old names in Zhou et al. such as *Leis axyridis*, and *Delphinus capensis*); the rest are kept-apart checklist species, above.
- **Not reachable or not used:** GROMS (Global Register of Migratory Species) is offline and not on GBIF. Dryad blocks scripted downloads; the Zenodo copy was used. The CMS Appendices are not used: their only machine-readable list, Species+, may not be redistributed. EuroBaTrait has distances but no migratory flag. The IUCN Red List needs a key and may not be redistributed; Hardesty-Moore et al. 2018 (supplement on figshare) codes its species from it and is not used. Lascelles et al. 2014, Teitelbaum et al. 2015 and Eyres et al. 2017 are under Wiley's terms. Hawkes et al. 2024 (Pyrenees) names eleven species, all in the register from other sources. Florio et al. 2020 (Sahel) lists insects caught at altitude without calling each a migrant.
