# Migrations register

`register.json` lists every animal species that an open dataset attests as migratory: 5,439 species, built 2026-12-17. A species is here only because a file we downloaded lists it. Nothing was added from memory.

`register-notes.json` holds the working notes: names that were folded together, names GBIF could not place, and what each source left out. The site does not need it to show the register.

## Rebuild

From the project root (Node 20+, python3 with pandas, pyarrow and openpyxl, as `scripts/checklists/` already needs):

```
node scripts/migrations/build-register.mjs
node scripts/migrations/verify.mjs
```

`build-register.mjs` runs the whole chain: `fetch.mjs` (downloads into `data/raw/migrations/`, about 65 MB, skipped when the files are there), `prep.py` (reads the raw files into `data/raw/migrations/work/records.jsonl`), then matches names to GBIF and merges. GBIF answers are cached in `data/raw/migrations/gbif-match-cache.jsonl` and `gbif-vernacular-cache.jsonl`, so a rerun takes under a minute; a first run takes about 25 minutes at 8 requests a second.

Flags: `--offline` (no downloads, no prep, cache only), `--force-fetch` (download again), `--no-vernacular` (leave out the GBIF common names). `prep.py` converts one `.doc` table with macOS `textutil`.

## What counts as migratory, source by source

All files fetched 2026-12-12. "Species" is the number of register entries that cite the source.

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

By group: birds 2,182, fishes 2,040, insects 964, mammals 243, reptiles 2, other 8 (squids, cuttlefish, an octopus, a crab, prawns), amphibians 0.

## How the entries are put together

**One entry per species.** Each source name is matched to the GBIF backbone (`species/match`, `strict=true`, with the class as a hint). A match counts when it is exact, or fuzzy with GBIF confidence 95 or more, at species rank and in the right class. Names that fail get a second try without `strict`, kept only if the result is within two letter edits of the source spelling; this corrects misspelt genera in the review tables (27 names, listed in the notes under `matched_on_second_pass`).

**Synonyms.** When GBIF calls a name a synonym, `gbif` is the key of the accepted species (`speciesKey`). GBIF's `acceptedUsageKey` is not used directly because it sometimes points at a nominate subspecies.

**Which name is shown.** Birds keep the AVONET (BirdLife) name and fishes the FishBase name. Mammals, reptiles, insects and the rest are shown under GBIF's accepted name, with GBIF's order and family, because their sources date from 2009 to 2026 and spell and place species differently. The notes file lists every entry whose source names differ from the name shown (`folded`).

**Two checklist species, one GBIF species.** In 50 cases AVONET or FishBase counts two or three species where GBIF counts one (Northern Harrier and Hen Harrier, for example). Both stay in the register. The one GBIF accepts keeps the key; the other has `gbif: null`. No key is used twice.


**Kinds.** `kinds` joins what the sources say, in a fixed order. It is empty for 912 entries whose only sources say "migratory" and nothing more (the fly and butterfly lists, Soriano-Redondo, mammals of unknown type).

**Sort order.** By group in the order birds, mammals, fishes, reptiles, amphibians, insects, other; then by scientific name.

## Common names

`nameSources` in `register.json` credits where names come from. They are not evidence of migration and never appear in `src`.

- Birds: IOC World Bird List v15.2 multilingual sheet (CC BY 3.0), matched on the scientific name, then on the name another world list uses for the same IOC species (IOC's own comparison sheet). What is left falls back to the eBird/Clements names in `data/birds.json`.
- Fishes and marine animals: FishBase and SeaLifeBase. English is `FBname`. Spanish is one name from the common-names table: the preferred name, else the FAO name, else the AFS name, else the best-ranked vernacular, with ties going to Spain.
- Mammals: English from the Mammal Diversity Database (`data/checklists/mammals.json`), else the IUCN name carried in Gnanadesikan et al.
- Reptiles: SeaLifeBase, else the Catalogue of Life names in `data/checklists/reptiles.json`.
- Where none of these has a name, the name most GBIF source checklists agree on (GBIF vernacular names, English and Spanish). This supplies 884 English and 526 Spanish names, mostly insects and Spanish mammal names. They are uneven in spelling and capitalisation. `register-notes.json` lists the entries under `names_from_gbif` so they can be hidden or checked.

English names: 4,883 of 5,439. Spanish names: 3,640.

## Licences that restrict use

- **FishBase and SeaLifeBase** are CC BY-NC: fine for a free nonprofit library, not for commercial reuse.

## Known gaps

- **Amphibians: none.** No open dataset flagging amphibian migration was found.
- **Insects** cover only butterflies (426), flies (438) and dragonflies (100). No open species list was found for migratory moths, locusts, beetles or bugs.
- **Butterflies.** The fuller list of 568 species in Chowdhury et al. 2021 (Biological Reviews, Table S1) sits behind Wiley's download wall. The Zenodo map archive by the same author is used instead.
- **Reptiles.** Only the two SeaLifeBase marks as migratory. No open list of migratory reptiles was found; sea turtles appear in the room through their tracked journeys.
- **Mammals.** Gnanadesikan et al. could classify 1,062 of 5,420 mammals; the other 4,358 were data deficient or unclear, so absence here is not evidence of staying put. One of their 235 migrants (*Camelus ferus*) has no GBIF species match; *Miniopterus oceanensis* is folded into *M. schreibersii*.
- **Birds.** AVONET codes some well-known migrants as sedentary (Purple Martin, Brown Pelican), so they are absent. House Sparrow is coded 1 (sedentary) in AVONET's BirdLife sheet and is absent.
- **Fishes.** FishBase fills `AnaCat` for 4,045 of 36,132 species; the rest are blank, not known residents.
- **No GBIF key:** 105 entries: 49 have no confident match (new fish genera, misspelt names in the fly table); the rest are kept-apart checklist species, above.
- **Not reachable or not used:** GROMS (Global Register of Migratory Species) is offline and not on GBIF. Dryad blocks scripted downloads; the Zenodo copy was used. The CMS Appendices are not used: their only machine-readable list, Species+, may not be redistributed. EuroBaTrait has distances but no migratory flag. The IUCN Red List needs a key.
