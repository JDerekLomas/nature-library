# Migration tracks: how they were made

Real journeys of tagged animals for the Migrations room, taken from openly licensed tracking datasets. One JSON file per species in `public/migrations/tracks/`, an index in `data/migrations/tracks-index.json`. Every point is a fix published in the cited dataset, thinned and cleaned as described below; nothing is drawn or modelled, and no point is added. The one exception to "as published" is light-level geolocator tracks, whose positions are five-day running medians of the published fixes (marked `smoothed`).

Built 2026-12-29: 272 species, 1704 individuals (birds 179 species / 1199 individuals, fishes 34 species / 172 individuals, mammals 51 species / 276 individuals, other 1 species / 1 individuals, reptiles 7 species / 56 individuals).

This file is written by `07_readme.py` from the logs in `cache/`; the hand-written notes come from `notes.md`.

## Rerun

Python 3.9+ and curl; no other dependencies. Movebank, Zenodo and OBIS files are streamed through curl and reduced on the fly, never stored; USGS ScienceBase and single Zenodo / Dryad tables are streamed the same way; a GBIF Darwin Core archive (and a zipped USGS table) is downloaded to `data/raw/tracks/`, read and deleted. Small per-dataset results go to `data/raw/tracks/parts/` (gitignored); `05_build.py` needs them, so keep them until the build is final.

```sh
cd scripts/tracks
python3 01_list_mdr.py            # list the Movebank Data Repository (cache/mdr-packages.json)
python3 01b_mdr_names.py          # its common names (cache/names-en.json)
python3 02_process_mdr.py --max-mb 50   # read every package up to 50 MB
python3 02_process_mdr.py --doi-file <list> --file-cap-mb 40 --pkg-cap-mb 45   # chosen larger packages, first 40 MB of each file
python3 03_process_zenodo.py      # INBO bird tracking on Zenodo (zenodo-records.txt)
python3 04a_list_obis.py          # tracking datasets in OBIS (cache/obis-datasets.json)
python3 04_process_obis.py        # read them
python3 04b_obis_tags.py          # tag type from the OBIS abstract where the title gives none (cache/obis-tags.json)
python3 03a_list_gbif.py          # tracking datasets on GBIF (cache/gbif-datasets.json)
python3 03c_list_gbif_tracking.py # GBIF datasets in the category Tracking: licence, organism ids (cache/gbif-tracking.json)
python3 03b_process_gbif.py <dataset keys>   # read named GBIF datasets (gbif-datasets.txt)
python3 08_process_usgs.py        # USGS tracking data releases on ScienceBase (usgs-items.txt)
python3 09_process_files.py       # single tables on Zenodo / Dryad (extra-datasets.json)
python3 05_build.py               # clean, pick individuals, write one file per species + index (asks GBIF for latitude bands, cached)
python3 06_check.py               # contract and cleaning-rule checker
python3 07_readme.py              # this file
```

Each processing step skips datasets already marked done in its log (`cache/*-log.json`); delete an entry to read that dataset again.

## What is done to a track

At the read stage (`02`, `03`, `03b`, `04`), per individual:

- Fixes the publisher flagged are dropped: Movebank `visible=false`, `manually-marked-outlier`, `algorithm-marked-outlier`, `import-marked-outlier` (unless `manually-marked-valid`), Argos location class `Z`; also null and 0,0 coordinates, and non-location sensors (ring recoveries, natural marks, accelerometers, raw light levels).
- One fix a day, the first of that day.
- A fix is dropped if reaching it from the last kept fix needs more than 150 km/h (birds) or 40 km/h (everything else), using the full timestamps.
- At most two years per individual: the 730-day window with the longest path.
- If more than 400 fixes remain, every nth is kept (and the last one).
- Coordinates rounded to 3 decimals. Where the publisher generalised or withheld coordinates (BirdMap withholds fixes inside Estonia; the ECOCEAN whale shark data are given to 0.1 degree) the published precision is kept and nothing is added.
- Domestic and experimental animals are left out (homing pigeons, pet cats, cattle, sheep, goats, dogs, horses).

At the build stage (`05_build.py`, function `clean_points` in `common.py`), on every track, in this order. The number of fixes each rule dropped is written on the track as `cleaned: {speed, equinox, range, smoothed}`.

1. **Equinox** (tag `geolocator` only). Fixes within 21 days either side of 20 March and 22 September are dropped. Light-level tags cannot give latitude around the equinoxes.
2. **Range** (tag `geolocator` only). Fixes whose latitude is outside the species' known range are dropped. The range comes from GBIF: the number of georeferenced occurrence records of the species in each 10-degree latitude band (`occurrence/search?taxonKey=…&decimalLatitude=lo,hi&hasCoordinate=true&limit=0`, cached in `cache/gbif-lat-bands.json`); it runs from the southernmost to the northernmost band holding at least one in two thousand of the species' records (and never fewer than 5), widened by 10 degrees each side. The share is there because GBIF holds stray records far outside the normal range of most common birds (vagrants, misidentifications, wrong coordinates): the wood warbler has 77 records between 20 and 30 degrees south out of 546,000. The rule is skipped for a species with no GBIF key or fewer than 50 records in all.
3. **Speed** (all tags). Walking in time order, a fix is dropped when reaching it from the last kept fix would need more than 1,800 km a day over a hop of more than 300 km. The earlier fix is kept; a run of dropped fixes ends at the first fix that is reachable. Days are counted from the dates.
4. **Median** (tag `geolocator` only). Each remaining fix is replaced by the median longitude and median latitude of that animal's fixes within 2 days either side of it. `smoothed: true` marks these tracks. A smoothed position is a running median of published positions, not a single published position; this is the one place where a point in a file is not a fix exactly as published. Dates are not changed and no point is added.

Acoustic tags have two rules of their own, because a tag code heard far from the study is often another study's animal (codes are reused):

- **Known cells** (tag `acoustic` only, before the speed rule). Fixes in a 10-degree cell where GBIF holds fewer than one in fifty thousand of the species' georeferenced records (and never fewer than 5) are dropped (`cache/gbif-cells.json`); counted under `cleaned.range`. Machine observations are left out of the counts, because tracking data, these detections among them, are published to GBIF too. Skipped for a species with no GBIF key or fewer than 50 records. The share is a judgement made on two cases: it has to drop Atlantic cod in California (23 records of 3 million) and keep Atlantic salmon off Labrador (248 of 1.5 million).
- **Swim speed and longest hop** (tag `acoustic` only). The speed rule uses 150 km a day over a hop of more than 150 km instead of 1,800 and 300, and a fix more than 500 km from the last kept fix is dropped however long the gap; both counted under `cleaned.speed`. An acoustic tag is only heard near a receiver, so one detection 500 km on has nothing in between to support it. This cuts some real journeys short (mackerel from Nova Scotia heard next off Cape Cod, eels and salmon heard again a year later) along with the false ones (eels and cod from Belgium "heard" in southern Norway).

For geolocators rules 1 and 2 run before the speed walk, so that the walk does not start from a wrong fix and then throw out the good ones after it.

A track is then kept only if:

- it has at least 10 fixes;
- its fixes are not all within 50 km of each other;
- for geolocators: no hop in the cleaned track still breaks the speed rule, and the track shows a movement of at least 1,000 km between its monthly median positions that is at least three times its own day-to-day scatter. A geolocator fix is good to one or two hundred kilometres at best, so smaller movements cannot be told from error. These tests choose individuals; they do not alter points.

Up to 8 individuals per species are written, ranked by greatest distance between two fixes (geolocators: between monthly medians), weighted up to double for a span of a year or more. The same animal published in two packages is taken once. If a file would pass 120 KB, tracks are thinned further (every nth fix).

`maxKm` in the index is the greatest great-circle distance between any two fixes of one written track, computed exactly.

## Sources, what worked and what did not

- **Movebank Data Repository** (datarepository.movebank.org, DSpace 7 REST API). Worked; the main source. 449 data packages listed with DOI, licence, citation, taxa and file links. Python's own HTTP client is refused by the server (connection closed), so all requests go through curl. CSV and zipped CSV files are streamed and never stored. Every package whose location files total up to 50 MB was read whole; of the larger ones a chosen set was read up to 40 MB a file (the files are sorted by animal, so this is the first animals in the file, each as far as it had been read). The rest are listed under "Not read".
- **Movebank public API**. `direct-read?entity_type=study` answers 401 without a login, so studies cannot be listed or their licence checked. Not used.
- **Zenodo**: the INBO / LifeWatch bird tracking series (community `oscibio`), Movebank-format `csv.gz`, CC0. Worked; the record ids read are in `zenodo-records.txt`. The multi-gigabyte gull and oystercatcher colony datasets were left out, the species being covered by smaller records.
- **OBIS** (api.obis.org v3). Worked. All 7,274 datasets were listed and those with tracking words in the title kept (`04a_list_obis.py`); a dataset is usable when its occurrence records carry an `organismID`. Read 10,000 records a request with a field list; a dataset is read up to 100,000 records (OBIS pages in id order, which is random with respect to animal and time, so a capped read is an even sample). The SCAR Retrospective Analysis of Antarctic Tracking Data (standardised version, CC BY 4.0) has no `organismID`; the individual is the first part of `occurrenceID` and the device is in `samplingProtocol`; it was read whole. Dataset paging uses `skip`, not `offset`; `eventid` is not a working filter.
- **GBIF**. The occurrence API returns about 5 KB a record and was too slow here for whole datasets; the datasets named in `gbif-datasets.txt` were read from their Darwin Core archives instead. `03a_list_gbif.py` only searches titles; its facet pass (which datasets carry organism ids) was stopped before it finished. Second pass (2026-12-29, `03c_list_gbif_tracking.py`): GBIF now files datasets under a category, and the category "Tracking" was listed whole; those with an open licence that OBIS does not also serve were checked for an `organismID` on the records (`cache/gbif-tracking.json`), and what that found is said under "Second round" below.
- **Australian Antarctic Data Centre** direct download of the Antarctic tracking data: the portal is a JavaScript application with no plain file link found; the same data were read through OBIS.
- **USGS ScienceBase** (sciencebase.gov catalog, JSON). Worked; second round, 2026-12-29 (`08_process_usgs.py`, items in `usgs-items.txt`). The Alaska Science Center "Tracking Data for ..." series gives one CSV of Argos or GPS fixes per species, each row with the animal, a plausibility flag from the publisher's own filter (Douglas Argos Filter: 0 plausible, 1 implausible) and whether the animal was alive, dead or had shed its tag. Only rows flagged plausible and alive are read. Every record used states "Creative Commons Zero v1.0 (CC0-1.0) Universal public domain dedication" in its rights field; a record with no such statement is rejected even though it is a US Government release (Lesser Scaup; the Alaska landbird and shorebird collections; green turtles of north-west Florida; Hawaiian seabirds and Gulf of Mexico brown pelicans, whose authors ask to be contacted before use). The "Raw Data" children are not read (same fixes without the flags). Not read because the positions are modelled or are not fixes: the Black Brant light-level geolocator child (positions given as a median with credible limits), the Emperor Goose geolocator child (a zip of light-level data, not opened), the polar bear CTCRW releases (random-walk model output), the walrus state-space model output, and the goose migration-altitude table (its rows repeat each fix by altitude band with a used/available mark; not pursued). The Black Brant VHF table did not have the animal, time and position columns the reader looks for and was not pursued (radio triangulation around one lagoon). The 2014 polar bear release and the ear-tag release were left out: the 1985-2015 release covers the same subpopulation.
- **Zenodo and Dryad, single tables** (`09_process_files.py`, tables named in `extra-datasets.json`). Searched by species and keyword through the Zenodo and Dryad search APIs (Dryad datasets are mirrored as Zenodo records, where the files were read). Used: white sharks of the south-west Indian Ocean (CC BY 4.0), beluga, narwhal and bowhead whale off Greenland (CC0), Serengeti wildebeest (CC0). The licence is read from the record at run time. Looked at and not used: see "Set aside" and "Second round".
- **US Animal Telemetry Network** (portal.atn.ioos.us). The portal is a JavaScript application with no plain listing or file links found. Its deployments reach OBIS, where they were read in the first round; nothing was taken from the portal itself.

## Known limits

- Argos fixes of poor location class are kept unless the publisher flagged them or they break a speed rule; Argos tracks can show errors of tens of kilometres, a few of hundreds.
- Geolocator tracks carry `smoothed: true` and should be drawn and described as approximate (error of the order of 200 km; no positions for six weeks around each equinox).
- Sampled datasets (large Movebank packages, OBIS datasets over 100,000 records) give real fixes but not every fix of every animal; "first fix of the day" is then the first among those read.
- The tag type comes from the Movebank `sensor-type` column where there is one. For OBIS and GBIF datasets it is inferred from the dataset title or the sampling protocol on the records; where the title says nothing, `04b_obis_tags.py` reads the dataset's abstract from OBIS and looks for the words there (`cache/obis-tags.json` keeps the sentence each answer rests on). A few datasets are ruled by hand in `tag-overrides.json`, with the reason. Pop-up archival tags on fishes and sharks position by light and are filed as `geolocator`, so the geolocator rules apply to them. The tag stays `other` where nothing says or where a dataset mixes tag types without marking the records. This matters because a geolocator dataset filed as `other` escapes the geolocator rules: the white-necked petrel and little penguin datasets are the ones left in that state.
- Acoustic tags are only heard near a receiver, and tag codes are reused between studies, so a detection far from the study area can be someone else's animal. The acoustic rules above remove the plain cases (Newfoundland cod "heard" in California, sea trout 430 km away and back within a day, single detections a thousand kilometres off). Tracks and datasets seen to be wrong on review are also left out by hand in `exclude.json`, each with its reason (list under "Tracks left out by hand"). What remains are journeys heard in steps of under 500 km (salmon from Cape Breton to Labrador, bull and tiger sharks along the coast of South Africa and Mozambique, blue sharks on the Scotian Shelf). They look like known movements but have not been checked against the publishing studies. Treat acoustic tracks as the weakest in the set.
- English names come from the Movebank repository's taxon records, otherwise the most frequent English vernacular name in GBIF; a few are corrected by hand in `name-overrides.json` (the repository lists the king vulture as "Hermit Warbler"). Scientific names are GBIF backbone accepted names. The American goshawk is left out: GBIF matches *Astur atricapillus* to an unplaced *Falco atricapillus*, and its tagged birds did not migrate.
- Many files are of animals that move but do not migrate (deer, carnivores, some vultures and ducks with a greatest distance of 50 to 300 km). They pass the 50 km rule and are kept; `maxKm` in the index tells them apart.
- Tracks of released, rehabilitated or translocated animals are not separated from wild ones.

## Second round (2026-12-29)

Aim: famous migrants that were missing or thin. What the round added is in the tables below (USGS ScienceBase, three Zenodo / Dryad tables, one Movebank package left unread before). Notes on it:

- **Bar-tailed godwit.** The file now holds Alaska - New Zealand birds (*Limosa lapponica baueri*, E7 among them) and Siberia - Australia birds (*menzbieri*) from the USGS release; they outrank the earlier Australian stop-site dataset, which is listed under "read and not used".
- **Laysan and black-footed albatrosses** come from two OBIS-SEAMAP datasets of birds tracked from Tern Island in 1998 and 1999 (CC BY-NC), found by listing GBIF's "Tracking" category; the OBIS title search of the first round had missed them because their titles carry no tracking word. They were added to the OBIS list by id (`04a_list_obis.py --ids`) and read through OBIS, because the archive host GBIF points to (ipt.env.duke.edu) did not answer. These are breeding birds on feeding trips from the colony, not a seasonal migration, though the trips reach the Aleutians and California. The identifiers (302, 513, 552 ...) are taken to be one bird each within a season; this was not checked against the publications. The larger TOPP dataset of the same colony is left out by hand: see "Tracks left out by hand".
- **A Movebank package set aside as modelled.** "Suite of simple metrics reveals common movement syndromes across vertebrate taxa" (northern elephant seal, California sea lion, springbok and others) was read in this round and then removed: its readme says the tracks were resampled to one hour and the Argos data smoothed with a state-space model. It is now refused by `02_process_mdr.py` (`MODELLED`). The first round had never read it, so nothing already published came from it.
- **Raw Argos tables with no filter of the publisher's** (the white sharks). Read whole, the table gave sharks in mid-Atlantic within a week: mirror-image and other gross Argos errors that the speed rules do not catch, because a few thousand kilometres in a week is not too fast. Only fixes of location class 3, 2 or 1 are read from such a table (`lc_keep` in `extra-datasets.json`). This is stricter than the general rule, which keeps every class but Z, and it thins the tracks: some sharks are left with a dozen fixes. One shark (Kathryn) has three class 1-3 fixes over 17 days near 7 S 70 E, close to the Chagos Archipelago, before returning to Madagascar; this was not checked against the publication.
- **Ivory gull** (Dryad doi:10.5061/dryad.539m2, CC0) was read and then left out: even with classes 3, 2, 1 only, three of the twelve birds jump two to three thousand kilometres and back within days. The table is raw Argos output.
- **Serengeti wildebeest** positions are published as UTM eastings and northings without naming the zone. Zone 36 south on WGS84 is assumed, the only zone the Serengeti lies in; the converted tracks run from the Ngorongoro plains to the Mara, as they should. If the original datum was Arc 1960 the positions are off by up to a few hundred metres.
- **Caribou** timestamps are Alaska local time, so the "first fix of the day" is of the local day. The herds (Nelchina, Fortymile, Denali) move a few hundred kilometres; the long barren-ground migrations (Western Arctic, Porcupine) are not in an open dataset found here.
- **Polar bear** animals of the Southern Beaufort release are numbered 1, 2, 3 ... in the table and carry the prefix `SB-bear-` here.
- **Pacific loon, bowhead, narwhal**: the tags or the published tables cover part of the year, so a track can step several hundred kilometres across a gap of months.
- **Not found with an open licence and real fixes**: any insect (monarch, painted lady, green darner, hawkmoths: no open dataset of tracked individuals turned up in the Zenodo and Dryad searches; a track of one night could not pass the ten-days rule in any case), bluefin tunas (the one open dataset found gives model estimates), gray whale, saiga, eels at sea, common swift (one record under the Open Database Licence, which is not on the list of licences used), northern elephant seal (the one open Movebank package is modelled; the OBIS and GBIF datasets are cell summaries or carry no animal identifier).
- **Red knot** stays thin: the Movebank package on Kiawah and Seabrook islands holds radio detections without coordinates.
- **Duplicates seen while checking, from the first round, not changed**: three king eiders appear twice in `somateria-spectabilis.json`, once from the Movebank package and once from the OBIS dataset of the same study (the animal ids differ, so the build does not see they are the same).

## What the cleaning removed in this build

Without the build-stage rules the files would hold 280 species, 1814 tracks, 294442 fixes; with them 272 species, 1704 tracks, 274194 fixes. Fixes dropped from the written tracks: equinox 17609, range 576, speed 382. 308 geolocator tracks carry running-median positions. 132 candidate tracks fell under 10 fixes.

The range rule was applied to every geolocator species.

Species whose greatest distance changed by more than 20%: *Anas platyrhynchos* 390 to 300 km; *Anguilla anguilla* 2030 to 240 km; *Carcharhinus leucas* 2250 to 910 km; *Elaenia albiceps* 19560 to 6510 km; *Fratercula arctica* 14260 to 3870 km; *Fregata magnificens* 890 to 240 km; *Gadus morhua* 5570 to 760 km; *Lanius collurio* 17260 to 10370 km; *Oenanthe oenanthe* 7480 to 5580 km; *Oncorhynchus kisutch* 780 to 200 km; *Oncorhynchus mykiss* 470 to 330 km; *Oncorhynchus nerka* 860 to 420 km; *Oncorhynchus tshawytscha* 2300 to 270 km; *Phylloscopus sibillatrix* 18070 to 6030 km; *Prionace glauca* 1120 to 220 km; *Protonotaria citrea* 12570 to 5890 km; *Rallus aquaticus* 16170 to 5840 km; *Salmo salar* 1570 to 860 km; *Saxicola rubetra* 13600 to 8960 km; *Scomber scombrus* 2690 to 830 km.

Species left with no usable track: *Aetobatus narinari*, *Alosa pseudoharengus*, *Eidolon helvum*, *Steatornis caripensis*, *Sula dactylatra*, *Sula leucogaster*, *Sylvia atricapilla*, *Xiphias gladius*.

## Tracks left out by hand

- DFO-NL Atlantic Cod Telemetry — all individuals: acoustic detections of Newfoundland cod reported from California and Hawaii: tag codes shared with other studies.
- 2004_Gudena: Silver eel migration in the Gudena River, Denmark — individuals 5916: one detection at the Azores eight months after release in Denmark, nothing between: taken as another study's tag with the same code.
- 2015_PHD_VERHELST_EEL — all individuals: at least eleven of its eels are reported once, months or years after leaving the Scheldt, from southern Norway, north-west Spain or inland France (one there and back within a day): taken as other studies' tags with the same codes, and the dataset is left out whole.
- Maritimes Conservation Network: St. Anns Bank — individuals SABMPA-1283925-2022-12-05: Atlantic halibut reported off South Carolina three weeks after Nova Scotia, outside the species' range.
- /ACADIA Minas Passage of the Bay of Fundy fish Acoustic Telemetry — individuals NSP-1089107, NSP-1089105: striped bass reported from north-east Newfoundland and back in the Bay of Fundy two days later.
- *Coregonus huntsmani*, any dataset — all individuals: Atlantic whitefish, critically endangered and confined to one Nova Scotia river system; its one long track is a detection in Rhode Island, taken as another study's tag.
- IMOS - Animal Tracking Facility - Acoustic Tracking - Quality Controlled Detections — all individuals: the only individual identifier is the transmitter code, which is reused: fishes, a freshwater bass and a nautilus among them, appear to cross Australia within days.
- Tracking Data for Pacific Walrus — individuals 94: last heard in the Bering Sea in January 2003, then five fixes nine months later in Avacha Bay, Kamchatka, south of the walrus's range and all at one spot: taken as a tag brought ashore, though the publisher marks it alive.
- TOPP Albatrosses 2002-06 — all individuals: each bird carried a tag for one trip, but the identifier on the records is reused: several identifiers run over two breeding seasons, so one track would join two birds. The Tern Island datasets of 1998 and 1999 cover the same two species.

## Tag types ruled by hand

- Ascension Island green turtles migrations — `argos`: satellite telemetry (Luschi, Hays and others).
- Data from: Study "Migration routes of the Common Kestrel — `gps`: sensor type GNSS.
- Great and Scalloped hammerhead sharks tracking study — `other`: pop-up archival and SPOT satellite tags mixed, not told apart on the records.
- IMOS Animal Tracking Facility - Near-realtime seal activity — `argos`: satellite relay data loggers.
- Maine Department of Marine Resources Atlantic Halibut Tagging — `acoustic`: Ocean Tracking Network detection events.
- SMRU Elephant Seal Pup Tracking 1995-1996 — `argos`: Sea Mammal Research Unit satellite relay tags.
- Soft-plumaged Petrel (Pterodroma mollis) tracking from Antipodes Island — `geolocator`: no tag named in the metadata; year-round daily positions of a small petrel with a day-to-day scatter of 200 to 300 km are light-level geolocator positions.
- Tracking of fairy prions (Pachyptila vittata) from colony on cliffs by Dunedin — `geolocator`: as above; year-round daily positions, scatter 200 km a day.
- Tracks of breeding and non-breeding Chatham Island taiko — `geolocator`: as above; year-round daily positions, scatter 300 km a day.
- WAMSI Node 3.2.1 — `other`: acoustic and satellite tags mixed, not told apart on the records.
- Year-round at-sea movements of fairy prions (Pachyptila turtur) — `gps`: abstract: miniaturised GPS loggers; the geolocator data are not in the dataset.

## Datasets used

| Species | English | Dataset | Licence | Individuals |
|---|---|---|---|---|
| *Acipenser oxyrinchus* | Atlantic Sturgeon | [Large Scale Movements of Sturgeon in the St. Lawrence River System](https://doi.org/10.14286/wvoglt) | CC BY 4.0 | 8 |
| *Aegypius monachus* | Cinereous Vulture | [BirdMap Data - GPS tracking of Storks, Cranes and birds of prey, breeding in Northern and Eastern Europe](https://doi.org/10.15468/vnwmrx) | CC BY-NC 4.0 | 1 |
| *Ammodramus savannarum* | Grasshopper Sparrow | [Data from: Migratory patterns and connectivity of two North American grassland bird species [grasshopper sparrows]](https://doi.org/10.5441/001/1.c6b47s0r) | CC0 | 8 |
| *Anas acuta* | Northern Pintail | [Tracking Data for Northern Pintails (Anas acuta)](https://doi.org/10.5066/P90A6HW3) | CC0 | 8 |
| *Anas crecca* | Eurasian Teal | [Data from: Study "Eurasian teal, Giunchi, Italy"](https://doi.org/10.5441/001/1.250) | CC0 | 8 |
| *Anas platyrhynchos* | Mallard | [Data from: As the duck flies: estimating the dispersal of low-pathogenic avian influenza viruses by migrating mallards](https://doi.org/10.5441/001/1.3fv21n7m) | CC0 | 4 |
| *Anas platyrhynchos* | Mallard | [Data from: Tracking domestic ducks: a novel approach for documenting poultry market chains in the context of avian influenza transmission](https://doi.org/10.5441/001/1.38f467s7) | CC0 | 1 |
| *Anastomus oscitans* | Asian Openbill | [Data from: Satellite telemetry tracks flyways of Asian Openbill storks in relation to H5N1 avian influenza spread and ecological change](https://doi.org/10.5441/001/1.1j802v05) | CC0 | 5 |
| *Anguilla anguilla* | European Eel | [2013_ALBERTKANAAL - Acoustic telemetry data for European eel (Anguilla anguilla) and hatched Salmon (Salmo salar) in the Albert canal (Belgi](https://doi.org/10.14284/431) | CC0 | 7 |
| *Anguilla anguilla* | European Eel | [2012_LEOPOLDKANAAL - Acoustic telemetry data for European eel (Anguilla anguilla) in a polder area in Flanders (Belgium)](https://doi.org/10.14284/428) | CC0 | 1 |
| *Anser albifrons* | Greater White-fronted Goose | [Satellite Telemetry Data for Greater White-fronted Geese (Anser albifrons) Captured on the Arctic Coastal Plain of Alaska, 2013-2017](https://doi.org/10.5066/F7CV4GX2) | CC0 | 4 |
| *Anser albifrons* | Greater White-fronted Goose | [Data from: Flyway connectivity and exchange primarily driven by moult migration in geese [Pannonic population]](https://doi.org/10.5441/001/1.46b0mq21) | CC0 | 4 |
| *Anser brachyrhynchus* | Pink-footed Goose | [Data from: Foraging behaviour and fuel accumulation of capital breeders during spring migration as derived from a combination of satellite- ](https://doi.org/10.5441/001/1.s9s86319) | CC BY 4.0 | 8 |
| *Anser caerulescens* | Snow Goose | [Data from: Study "Greater snow goose migration" [part]](https://doi.org/10.5441/001/1.707) | CC BY-NC 4.0 | 1 |
| *Anser canagicus* | Emperor Goose | [Tracking Data for Emperor Geese (Anser canagicus) (ver 2.0, April 2026)](https://doi.org/10.5066/P9GJQ6LF) | CC0 | 8 |
| *Anser fabalis* | Bean Goose | [Data from: Birds of three worlds: moult migration to high Arctic expands a boreal‑temperate flyway to a third biome](https://doi.org/10.5441/001/1.22kk5126) | CC0 | 8 |
| *Anthropoides virgo* | Demoiselle Crane | [Data from: Study "1000 Cranes. Russia. Transbaikalia."](https://doi.org/10.5441/001/1.592) | CC BY 4.0 | 3 |
| *Anthropoides virgo* | Demoiselle Crane | [Data from: Study "1000 Cranes. Mongolia."](https://doi.org/10.5441/001/1.598) | CC BY-NC 4.0 | 3 |
| *Anthropoides virgo* | Demoiselle Crane | [Data from: Study "1000 Cranes. Russia. Volga-Ural Interfluve."](https://doi.org/10.5441/001/1.595) | CC BY 4.0 | 2 |
| *Antilocapra americana* | Pronghorn | [Data from: Study "Pronghorn (Antilocapra americana), Wyoming/Colorado, USA"](https://doi.org/10.5441/001/1.74pf3n2p) | CC0 | 3 |
| *Antrostomus vociferus* | Eastern Whip-poor-will | [Data from: Study "GPS tracking of eastern whip-poor-will"](https://doi.org/10.5441/001/1.k6s7916g) | CC0 | 8 |
| *Aptenodytes forsteri* | Emperor Penguin | [The Retrospective Analysis of Antarctic Tracking (Standardised) Data from the Scientific Committee on Antarctic Research](https://obis.org/dataset/48cb8624-a221-47ed-9a6d-b99b0bb394e0) | CC BY 4.0 | 4 |
| *Aptenodytes forsteri* | Emperor Penguin | [Data from: Juvenile emperor penguin range calls for extended conservation measures in the Southern Ocean](https://doi.org/10.5441/001/1.sg2s0f7q) | CC0 | 4 |
| *Aptenodytes patagonicus* | King Penguin | [The Retrospective Analysis of Antarctic Tracking (Standardised) Data from the Scientific Committee on Antarctic Research](https://obis.org/dataset/48cb8624-a221-47ed-9a6d-b99b0bb394e0) | CC BY 4.0 | 8 |
| *Aquila chrysaetos* | Golden Eagle | [Data from: Study "HawkWatch International Golden Eagles"](https://doi.org/10.5441/001/1.95r77m9k) | CC0 | 7 |
| *Aquila chrysaetos* | Golden Eagle | [Data from: Study "Golden Eagle Nevada"](https://doi.org/10.5441/001/1.693) | CC0 | 1 |
| *Aquila clanga* | Greater Spotted Eagle | [BirdMap Data - GPS tracking of Storks, Cranes and birds of prey, breeding in Northern and Eastern Europe](https://doi.org/10.15468/vnwmrx) | CC BY-NC 4.0 | 8 |
| *Aquila nipalensis* | Steppe Eagle | [Data from: Age-dependent response to anthropogenic habitat during migration of an endangered raptor](https://doi.org/10.5441/001/1.695) | CC0 | 1 |
| *Aquila pomarina* | Lesser Spotted Eagle | [BirdMap Data - GPS tracking of Storks, Cranes and birds of prey, breeding in Northern and Eastern Europe](https://doi.org/10.15468/vnwmrx) | CC BY-NC 4.0 | 8 |
| *Arctocephalus australis* | South American Fur Seal | [IMOS - AATAMS Facility Satellite Relay Tagging Program - Satellite tracking of pinnipeds - Delayed mode data, 2007-2017](https://obis.org/dataset/7dd348df-5e3b-4b37-8758-7a01e1234555) | CC BY-NC 4.0 | 8 |
| *Arctocephalus gazella* | Antarctic Fur Seal | [The Retrospective Analysis of Antarctic Tracking (Standardised) Data from the Scientific Committee on Antarctic Research](https://obis.org/dataset/48cb8624-a221-47ed-9a6d-b99b0bb394e0) | CC BY 4.0 | 8 |
| *Arctocephalus pusillus* | Brown Fur Seal | [IMOS - AATAMS Facility Satellite Relay Tagging Program - Satellite tracking of pinnipeds - Delayed mode data, 2007-2017](https://obis.org/dataset/7dd348df-5e3b-4b37-8758-7a01e1234555) | CC BY-NC 4.0 | 8 |
| *Artemisiospiza nevadensis* | Sagebrush Sparrow | [Data from: Migratory, molting, and overwintering strategies of sagebrush-associated songbirds are diverse and flexible](https://doi.org/https://doi.org/10.5441/001/1.749) | CC0 | 8 |
| *Asio flammeus* | Short-eared Owl | [BOP_RODENT - Rodent specialized birds of prey (Circus, Asio, Buteo) in Flanders (Belgium)](https://doi.org/10.5281/zenodo.23340023) | CC0 | 5 |
| *Asio flammeus* | Short-eared Owl | [Data from: New York State bald eagle report 2010](https://doi.org/10.5441/001/1.s65q50j0) | CC0 | 3 |
| *Balaena mysticetus* | Bowhead Whale | [Future seasonal changes in habitat for Arctic whales during predicted ocean warming](https://doi.org/10.5061/dryad.tqjq2bw2c) | CC0 | 8 |
| *Balaenoptera borealis* | Sei Whale | [Long-Distance Movement of a Sei Whale in the North Atlantic, 2005](https://doi.org/10.82144/23db2128) | CC BY 4.0 | 1 |
| *Balaenoptera musculus* | Blue Whale | [Data from: Behavioural estimation of blue whale movements in the Northeast Pacific from state-space model analysis of satellite tracks](https://doi.org/10.5441/001/1.5ph88fk2) | CC0 | 8 |
| *Balaenoptera physalus* | Fin Whale | [Data from: Fin whale movements in the Gulf of California, Mexico, from satellite telemetry](https://doi.org/10.5441/001/1.65h5s5p2) | CC0 | 4 |
| *Balaenoptera physalus* | Fin Whale | [Data from: Study "Blue and fin whales Southern California 2014-2015 - Argos data"](https://doi.org/10.5441/001/1.98f5r6d0) | CC0 | 3 |
| *Balaenoptera physalus* | Fin Whale | [Data from: Scales of blue and fin whale feeding behavior off California, USA, with implications for prey patchiness](https://doi.org/10.5441/001/1.47h576f2) | CC0 | 1 |
| *Bartramia longicauda* | Upland Sandpiper | [Data from: Migration patterns of upland sandpipers in the western hemisphere](https://doi.org/10.5441/001/1.3pt25757) | CC0 | 8 |
| *Botaurus stellaris* | Eurasian Bittern | [BirdMap Data - GPS tracking of Storks, Cranes and birds of prey, breeding in Northern and Eastern Europe](https://doi.org/10.15468/vnwmrx) | CC BY-NC 4.0 | 8 |
| *Brachyramphus brevirostris* | Kittlitz's Murrelet | [Tracking Data for Kittlitz's Murrelets (Brachyramphus brevirostris)](https://doi.org/10.5066/P9MMVP9I) | CC0 | 8 |
| *Brachyramphus marmoratus* | Marbled Murrelet | [Data from: Study "Marbled Murrelet satellite tracking data from British Columbia, Canada 2014-2016"](https://doi.org/10.5441/001/1.j0d889f0) | CC0 | 3 |
| *Brachyramphus marmoratus* | Marbled Murrelet | [Data from: Study "Marbled Murrelets at Clayoquot Sound, British Columbia, Canada (2000-2002)"](https://doi.org/10.5441/001/1.kg210889) | CC0 | 5 |
| *Branta leucopsis* | Barnacle Goose | [Data from: Forecasting spring from afar? Timing of migration and predictability of phenology along different migration routes of an avian he](https://doi.org/10.5441/001/1.ps244r11) | CC0 | 8 |
| *Bubo scandiacus* | Snowy Owl | [Data from: Is pre-breeding prospecting behaviour affected by snow cover in the irruptive snowy owl? A test using state-space modelling and e](https://doi.org/10.5441/001/1.32rf091b) | CC0 | 8 |
| *Buteo buteo* | Common Buzzard | [BirdMap Data - GPS tracking of Storks, Cranes and birds of prey, breeding in Northern and Eastern Europe](https://doi.org/10.15468/vnwmrx) | CC BY-NC 4.0 | 2 |
| *Buteo lagopus* | Rough-legged Buzzard | [Data from: Longer days enable higher diurnal activity for migratory birds [rough-legged buzzards]](https://doi.org/10.5441/001/1.dg3sm625) | CC0 | 8 |
| *Buteo swainsoni* | Swainson's Hawk | [Data from: Space use by Swainson's hawk (Buteo swainsoni) in the Natomas Basin, California](https://doi.org/10.5441/001/1.6p427t2f) | CC BY-NC 4.0 | 5 |
| *Calidris canutus* | Red Knot | [Data from: Study "Locations of second-year rufa Red Knots in Florida, 2024"](https://doi.org/10.5441/001/1.654) | CC0 | 8 |
| *Calidris ferruginea* | Curlew Sandpiper | [Data from: Migration strategy as an indicator of resilience to change in two shorebird species with contrasting population trajectories [cur](https://doi.org/10.5441/001/1.g2n3ps20) | CC0 | 7 |
| *Calidris ferruginea* | Curlew Sandpiper | [Tracking Red-necked stints (Calidris ruficollis) and Curlew sandpipers (Calidris ferruginea)  along the  East Asian-Australasian Flyway (EAA](https://obis.org/dataset/f47b3e69-0124-4fb8-b6fd-a655dd2c935a) | CC BY-NC 4.0 | 1 |
| *Calidris ruficollis* | Red-necked Stint | [Data from: Migration strategy as an indicator of resilience to change in two shorebird species with contrasting population trajectories [red](https://doi.org/10.5441/001/1.s07tk38d) | CC0 | 6 |
| *Calidris ruficollis* | Red-necked Stint | [Tracking Red-necked stints (Calidris ruficollis) and Curlew sandpipers (Calidris ferruginea)  along the  East Asian-Australasian Flyway (EAA](https://obis.org/dataset/f47b3e69-0124-4fb8-b6fd-a655dd2c935a) | CC BY-NC 4.0 | 2 |
| *Calidris subruficollis* | Buff-breasted Sandpiper | [Tracking Data for Buff-breasted Sandpipers (Calidris subruficollis)](https://doi.org/10.5066/P9TYMUID) | CC0 | 8 |
| *Calidris tenuirostris* | Great Knot | [Location of  stopping sites from satellite tracking of 32 Great Knots (Calidris tenuirostris)  in the East Asian–Australasian Flyway (EAAF).](https://obis.org/dataset/f4b07adc-cd2a-4b82-89d4-acb8155e2115) | CC0 | 5 |
| *Calonectris diomedea* | Scopoli's Shearwater | [Data from: Pre-laying movements of male and female Scopoli's Shearwaters Calonectris diomedea in the Central Mediterranean](https://doi.org/https://doi.org/10.5441/001/1.734) | CC BY-NC 4.0 | 7 |
| *Calonectris diomedea* | Scopoli's Shearwater | [Data from: Olfaction and topography, but not magnetic cues, control navigation in a pelagic seabird: displacements with shearwaters in the M](https://doi.org/10.5441/001/1.tc76g560) | CC BY-NC 4.0 | 1 |
| *Canis latrans* | Coyote | [Data from: Study "GPS tracking of bobcats and coyotes in northern Washington"](https://doi.org/10.5441/001/1.gm93267b) | CC0 | 1 |
| *Canis latrans* | Coyote | [Data from: Study "Illinois white-tailed deer and predators"](https://doi.org/10.5441/001/1.649) | CC BY-NC 4.0 | 1 |
| *Canis lupus* | Gray Wolf | [Data from: Study "Hebblewhite Alberta-BC Wolves"](https://doi.org/10.5441/001/1.662) | CC BY 4.0 | 6 |
| *Canis lupus* | Gray Wolf | [Data from: Study "Wolves, Stahler, Yellowstone National Park" [part]](https://doi.org/10.5441/001/1.717) | CC0 | 1 |
| *Canis lupus* | Gray Wolf | [Data from: Wolf ecology and caribou-primary prey-wolf spatial relationships in low productivity peatland complexes in northeastern Alberta](https://doi.org/10.5441/001/1.7vr1k987) | CC0 | 1 |
| *Canis mesomelas* | Black-backed Jackal | [Data from: Resource-driven encounters among consumers and implications for the spread of infectious disease](https://doi.org/10.5441/001/1.n1r7ds5r) | CC0 | 1 |
| *Caracal caracal* | Caracal | [Data from: Study "Caracal movement ecology study in Cape Town, South Africa"](https://doi.org/10.5441/001/1.317_2) | CC0 | 1 |
| *Carcharhinus acronotus* | Blacknose Shark | [BTSNP Tags and Array- Natal philopatry in blacktip sharks](https://obis.org/dataset/c5e06e5d-7775-4df2-a24f-18babe51fc28) | CC BY 4.0 | 4 |
| *Carcharhinus leucas* | Bull Shark | [Ponta do Ouro zambezi shark tracking](https://doi.org/10.14286/sjgvzw) | CC BY 4.0 | 6 |
| *Carcharhinus leucas* | Bull Shark | [BTSNP Tags and Array- Natal philopatry in blacktip sharks](https://obis.org/dataset/c5e06e5d-7775-4df2-a24f-18babe51fc28) | CC BY 4.0 | 2 |
| *Carcharhinus limbatus* | Blacktip Shark | [BTSNP Tags and Array- Natal philopatry in blacktip sharks](https://obis.org/dataset/c5e06e5d-7775-4df2-a24f-18babe51fc28) | CC BY 4.0 | 8 |
| *Carcharodon carcharias* | Great White Shark | [Satellite tracking data of white sharks in the southwest Indian Ocean (2012-2014)](https://doi.org/10.5281/zenodo.5575189) | CC BY 4.0 | 8 |
| *Caretta caretta* | Loggerhead Sea Turtle | [NMFS Turtle Tracking](https://doi.org/10.82144/a625ffd3) | CC BY-NC 4.0 | 7 |
| *Caretta caretta* | Loggerhead Sea Turtle | [Data from: Latitudinal cline in the ratio of foraging dichotomy in the North Pacific population of loggerhead turtles revealed a priority co](https://doi.org/10.5441/001/1.m3c90703) | CC0 | 1 |
| *Carpodacus erythrinus* | Common Rosefinch | [Data from: The Indo-European Flyway: opportunities and constraints reflected by common rosefinches breeding across Europe](https://doi.org/10.5441/001/1.034jj41h) | CC0 | 8 |
| *Cathartes aura* | Turkey Vulture | [Data from: Wing size but not wing shape is related to migratory behavior in a soaring bird](https://doi.org/10.5441/001/1.37r2b884) | CC0 | 8 |
| *Cathartes melambrotus* | Greater Yellow-headed Vulture | [Data from: Scouts vs usurpers: alternative foraging strategies facilitate coexistence between Neotropical cathartid vultures](https://doi.org/10.5441/001/1.320) | CC0 | 4 |
| *Cerorhinca monocerata* | Rhinoceros Auklet | [Data from: Study "Rhinoceros Auklet North American Pacific Coast (GLS)"](https://doi.org/10.5441/001/1.618) | CC BY-NC 4.0 | 8 |
| *Cervus elaphus* | Red Deer | [Data from: A multi-scale test of the forage maturation hypothesis in a partially migratory ungulate population](https://doi.org/10.5441/001/1.k8s2g5v7) | CC0 | 8 |
| *Cetorhinus maximus* | Basking Shark | [Biologging data associated with Wide-ranging, year-round breaching behaviour of basking sharks revealed by long-term biologging](https://seamap.env.duke.edu/dataset/2383) | CC BY-NC 4.0 | 4 |
| *Charadrius hiaticula* | Common Ringed Plover | [Data from: Seasonal variation in migration strategies used to cross ecological barriers in a Nearctic migrant wintering in Africa](https://doi.org/10.5441/001/1.f01v7r80) | CC0 | 8 |
| *Chelonia mydas* | Green Sea Turtle | [Pacific turtle tracks: Turtle-Safe Seas Project](https://doi.org/10.82144/4a23829e) | CC BY-NC 4.0 | 2 |
| *Chelonia mydas* | Green Sea Turtle | [Data from: Study "Green turtles (Chelonia Mydas); Hays; Chagos Archipelago, Western Indian Ocean"](https://doi.org/10.5441/001/1.313) | CC0 | 6 |
| *Chionoecetes opilio* | Snow Crab | [Scotian Shelf Snow Crab Tagging](https://obis.org/dataset/d5d038ac-e400-4381-8283-a0ef9efa9dae) | CC BY 4.0 | 1 |
| *Chordeiles minor* | Common Nighthawk | [Data from: Non-breeding ecology of a Neotropical-Nearctic migrant, the Common Nighthawk (Chordeiles minor): Habitat, activity patterns, molt](https://doi.org/10.5441/001/1.287) | CC0 | 3 |
| *Ciconia ciconia* | White Stork | [Data from: Study "MPIAB Argos white stork tracking (1991-2017)"](https://doi.org/10.5441/001/1.k29d81dh) | CC0 | 7 |
| *Ciconia ciconia* | White Stork | [Data from: Costs of migratory decisions: a comparison across eight white stork populations](https://doi.org/10.5441/001/1.78152p3q) | CC0 | 1 |
| *Ciconia nigra* | Black Stork | [BirdMap Data - GPS tracking of Storks, Cranes and birds of prey, breeding in Northern and Eastern Europe](https://doi.org/10.15468/vnwmrx) | CC BY-NC 4.0 | 8 |
| *Circus aeruginosus* | Western Marsh Harrier | [H_GRONINGEN - Western marsh harriers (Circus aeruginosus, Accipitridae) breeding in Groningen (the Netherlands)](https://doi.org/10.5281/zenodo.10053658) | CC0 | 2 |
| *Circus aeruginosus* | Western Marsh Harrier | [BOP_RODENT - Rodent specialized birds of prey (Circus, Asio, Buteo) in Flanders (Belgium)](https://doi.org/10.5281/zenodo.23340023) | CC0 | 5 |
| *Circus aeruginosus* | Western Marsh Harrier | [MH_ANTWERPEN - Western marsh harriers (Circus aeruginosus, Accipitridae) breeding near Antwerp (Belgium)](https://doi.org/10.5281/zenodo.22282061) | CC0 | 1 |
| *Circus cyaneus* | Hen Harrier | [BOP_RODENT - Rodent specialized birds of prey (Circus, Asio, Buteo) in Flanders (Belgium)](https://doi.org/10.5281/zenodo.23340023) | CC0 | 8 |
| *Circus pygargus* | Montagu's Harrier | [Data from: Migratory connectivity and population specific migration routes in a long-distance migratory bird](https://doi.org/10.5441/001/1.tb272jc1) | CC0 | 8 |
| *Clangula hyemalis* | Long-tailed Duck | [Data from: Movement of long-tailed ducks marked on the Yukon-Kuskokwim Delta, Alaska 1998-2000 (data from Petersen et al. 2003)](https://doi.org/10.5441/001/1.1rc3hj8d) | CC0 | 8 |
| *Clupea harengus* | Atlantic Herring | [Quoddy Region Pelagics Telemetry](https://obis.org/dataset/a390823a-2a59-4680-9f42-c34af84eeae8) | CC BY 4.0 | 4 |
| *Connochaetes taurinus* | Blue Wildebeest | [Data for: Inferring spatially-varying animal movement characteristics using a hierarchical continuous-time velocity model](https://doi.org/10.5061/dryad.5tb2rbp76) | CC0 | 8 |
| *Coragyps atratus* | Black Vulture | [Data from: Wing size but not wing shape is related to migratory behavior in a soaring bird](https://doi.org/10.5441/001/1.37r2b884) | CC0 | 2 |
| *Crex crex* | Corn Crake | [CREX_VLAANDEREN - Corn crakes (Crex crex, Rallidae) in Flanders (Belgium)](https://doi.org/10.5281/zenodo.23097283) | CC0 | 4 |
| *Crocodylus porosus* | Estuarine Crocodile | [Tracking saltwater crocodiles on the Wenlock River, Cape York, Queensland, Australia (2009 - 2016)](https://obis.org/dataset/432ed34a-7efd-4a5b-be77-d4719d68c391) | CC BY-NC 4.0 | 8 |
| *Cuculus canorus* | Common Cuckoo | [Data from: Flying on their own wings: young and adult cuckoos respond similarly to long-distance displacement during migration](https://doi.org/10.5441/001/1.vk36vq82) | CC0 | 8 |
| *Cuculus gularis* | African Cuckoo | [Data from: Intra-African movements of the African Cuckoo Cuculus gularis as revealed by satellite telemetry](https://doi.org/10.5441/001/1.b800b7c3) | CC0 | 3 |
| *Cygnus columbianus* | Tundra Swan | [Tracking Data for Tundra Swans (Cygnus columbianus)](https://doi.org/10.5066/P9KBR79C) | CC0 | 8 |
| *Cygnus cygnus* | Whooper Swan | [Tracking Data for Whooper Swans (Cygnus cygnus)](https://doi.org/10.5066/P9ELFTSV) | CC0 | 7 |
| *Cygnus cygnus* | Whooper Swan | [Data from: Moulting sites of Latvian whooper swan Cygnus cygnus cygnets fitted with GPS-GSM transmitters](https://doi.org/10.5441/001/1.f89984gn) | CC0 | 1 |
| *Delphinapterus leucas* | Beluga | [Future seasonal changes in habitat for Arctic whales during predicted ocean warming](https://doi.org/10.5061/dryad.tqjq2bw2c) | CC0 | 8 |
| *Dermochelys coriacea* | Leatherback Sea Turtle | [Revealing migratory behaviour of South African leatherback turtles](https://doi.org/10.82144/cf4235bc) | CC BY-NC 4.0 | 5 |
| *Dermochelys coriacea* | Leatherback Sea Turtle | [Leatherback Tracking in South Africa](https://doi.org/10.82144/e379e535) | CC BY 4.0 | 3 |
| *Diomedea exulans* | Wandering Albatross | [The Retrospective Analysis of Antarctic Tracking (Standardised) Data from the Scientific Committee on Antarctic Research](https://obis.org/dataset/48cb8624-a221-47ed-9a6d-b99b0bb394e0) | CC BY 4.0 | 8 |
| *Diomedea sanfordi* | Northern Royal Albatross | [Fledging behaviour of juvenile northern royal albatrosses (Diomedea sanfordi): a GPS tracking study (2007-2008)](https://obis.org/dataset/bf63eaf2-071f-491c-93f2-4c21fb0c46ca) | CC BY-NC 4.0 | 3 |
| *Dugong dugon* | Dugong | [Satellite Tracking of Dugongs and Green Turtles in Torres Strait and Shoalwater Bay, Queensland, Australia (2009-2012)](https://obis.org/dataset/08d6a561-fe83-47cb-81dd-913353935c18) | CC BY-NC 4.0 | 5 |
| *Dugong dugon* | Dugong | [Dugong movements Kimberley, WAMSI Project 1.2.5, Australia (2016-2017)](https://zoatrack.org/projects/413/) | CC BY 4.0 | 3 |
| *Egretta tricolor* | Tricolored Heron | [Data from: Movement of White Ibis and Tricolored Herons tagged with satellite transmitters in coastal Alabama, U.S.](https://doi.org/10.5441/001/1.697) | CC0 | 8 |
| *Elaenia albiceps* | White-crested Elaenia | [Data from: Migratory timing, rate, routes and wintering areas of white-crested elaenia (Elaenia albiceps chilensis), a key seed disperser fo](https://doi.org/10.5441/001/1.406327g0) | CC0 | 8 |
| *Epinephelus itajara* | Goliath Grouper | [FSUGG Tags- Spawning migration patterns of the Atlantic Goliath Grouper](https://obis.org/dataset/ac446ff8-14f8-4760-91dc-20f7660464b0) | CC BY 4.0 | 8 |
| *Equus quagga* | Plains Zebra | [Data from: In search of greener pastures: using satellite images to predict the effects of environmental change on zebra migration](https://doi.org/10.5441/001/1.f3550b4f) | CC0 | 3 |
| *Eretmochelys imbricata* | Hawksbill Sea Turtle | [Sea turtle tracking in Bonaire 2003-2011](https://doi.org/10.82144/1c6f0a7e) | CC BY-NC 4.0 | 6 |
| *Eretmochelys imbricata* | Hawksbill Sea Turtle | [Data from: High accuracy tracking reveals how small conservation areas can protect marine megafauna](https://doi.org/10.5441/001/1.r72ph75f) | CC0 | 1 |
| *Eretmochelys imbricata* | Hawksbill Sea Turtle | [Satellite tagging of female hawksbill sea turtles (Eretmochelys imbricata) nesting on Groote Eylandt, Northern Territory, 2009-2011](https://obis.org/dataset/c5b1eba6-ac0d-4a72-a6d6-580aac693cb1) | CC BY 4.0 | 1 |
| *Erignathus barbatus* | Bearded Seal | [Bearded seal (Erignathus barbatus) location data from a satellite telemetry tag (ptt id 66983) deployed in the Bering Sea, Chukchi Sea, and ](https://obis.org/dataset/e62938c3-ad57-453b-9979-e8d1af0cb909) | CC0 | 1 |
| *Eudocimus albus* | American White Ibis | [Data from: Movement of White Ibis and Tricolored Herons tagged with satellite transmitters in coastal Alabama, U.S.](https://doi.org/10.5441/001/1.697) | CC0 | 6 |
| *Eudocimus albus* | American White Ibis | [Data from: The movements of a recently urbanized wading bird reveal changes in season timing and length related to resource use](https://doi.org/10.5441/001/1.8ms50757) | CC BY-NC 4.0 | 2 |
| *Eudyptes chrysolophus* | Macaroni Penguin | [The Retrospective Analysis of Antarctic Tracking (Standardised) Data from the Scientific Committee on Antarctic Research](https://obis.org/dataset/48cb8624-a221-47ed-9a6d-b99b0bb394e0) | CC BY 4.0 | 8 |
| *Eudyptes schlegeli* | Royal Penguin | [The Retrospective Analysis of Antarctic Tracking (Standardised) Data from the Scientific Committee on Antarctic Research](https://obis.org/dataset/48cb8624-a221-47ed-9a6d-b99b0bb394e0) | CC BY 4.0 | 8 |
| *Eudyptula minor* | Little Penguin | [Tracking of Little Penguins (Eudyptula minor) from Montague Islands, New South Wales coast, Australia (2012-2019)](https://obis.org/dataset/33edf19e-249d-4d20-993b-7c7f34e7bace) | CC BY 4.0 | 1 |
| *Falco peregrinus* | Peregrine Falcon | [Data from: The history and range expansion of peregrine falcons in the Thule area, northwest Greenland](https://doi.org/10.5441/001/1.b3b511d2) | CC0 | 7 |
| *Falco peregrinus* | Peregrine Falcon | [Data from: New York State bald eagle report 2010](https://doi.org/10.5441/001/1.s65q50j0) | CC0 | 1 |
| *Falco rusticolus* | Gyrfalcon | [Data from: Seasonal movements of Gyrfalcons Falco rusticolus include extensive periods at sea [Northwest Greenland]](https://doi.org/10.5441/001/1.3833b9n1) | CC0 | 2 |
| *Falco rusticolus* | Gyrfalcon | [Data from: Seasonal movements of Gyrfalcons Falco rusticolus include extensive periods at sea [Maniitsoq]](https://doi.org/10.5441/001/1.qv4p2cg7) | CC0 | 2 |
| *Falco rusticolus* | Gyrfalcon | [Data from: Seasonal movements of Gyrfalcons Falco rusticolus include extensive periods at sea [East Greenland]](https://doi.org/10.5441/001/1.n0m7gd47) | CC0 | 4 |
| *Falco tinnunculus* | Eurasian Kestrel | [Data from: Study "Migration routes of the Common Kestrel passing through Guiyang, China"](https://doi.org/10.5441/001/1.606) | CC0 | 1 |
| *Ficedula hypoleuca* | European Pied Flycatcher | [Data from: Geolocators reveal variation and sex-specific differences in the migratory strategies of a long-distance migrant](https://doi.org/10.5441/001/1.1732qn7j) | CC0 | 6 |
| *Fratercula arctica* | Atlantic Puffin | [Data from: Migratory movements of Atlantic puffins Fratercula arctica naumanni from High Arctic Greenland](https://doi.org/10.5441/001/1.nr8qv005) | CC0 | 8 |
| *Fratercula cirrhata* | Tufted Puffin | [Tracking Data for Tufted Puffins (Fratercula cirrhata)](https://doi.org/10.5066/P9L9EIUI) | CC0 | 1 |
| *Fregata magnificens* | Magnificent Frigatebird | [University of Liverpool seabird tracking in Anguilla 2012-2015](https://doi.org/10.82144/aef3a0fc) | CC BY-NC 4.0 | 3 |
| *Fulmarus glacialis* | Northern Fulmar | [Tracking Data for Northern Fulmars (Fulmarus glacialis)](https://doi.org/10.5066/P992BR5E) | CC0 | 8 |
| *Gadus morhua* | Atlantic Cod | [Estimation of Cod Movements in the Northern Gulf (3Pn, 4RS) in the Strait of Belle Isle](https://doi.org/10.14286/puocme) | CC BY 4.0 | 8 |
| *Galeocerdo cuvier* | Tiger Shark | [WAMSI Node 3.2.1 - Diversity, abundance and habitat utilisation of sharks and rays, Ningaloo Marine Park, Western Australia (2007-2009) - tr](https://obis.org/dataset/2d66275a-72b3-49cf-bd5d-974a53477f20) | CC BY-NC 4.0 | 3 |
| *Galeocerdo cuvier* | Tiger Shark | [Ponta do Ouro zambezi shark tracking](https://doi.org/10.14286/sjgvzw) | CC BY 4.0 | 5 |
| *Gavia adamsii* | Yellow-billed Loon | [Tracking Data for Yellow-billed Loons (Gavia adamsii)](https://doi.org/10.5066/P9UKHJ22) | CC0 | 8 |
| *Gavia pacifica* | Pacific Loon | [Tracking Data for Pacific Loons (Gavia pacifica)](https://doi.org/10.5066/P9NNN2XY) | CC0 | 8 |
| *Gavia stellata* | Red-throated Loon | [Tracking Data for Red-throated Loons (Gavia stellata) (ver 2.0, February 2020)](https://doi.org/10.5066/F7TH8KVH) | CC0 | 8 |
| *Gelochelidon nilotica* | Gull-billed Tern | [Data from: Satellite telemetry reveals strong fidelity to migration routes and wintering grounds for the gull-billed tern (Gelochelidon nilo](https://doi.org/10.5441/001/1.d73t7vt8) | CC0 | 6 |
| *Globicephala macrorhynchus* | Short-finned Pilot Whale | [Short-finned pilot whale (Globicephala macrorhynchus) location data from a satellite telemetry tag (ptt id 85568) deployed in the Hawaiian I](https://obis.org/dataset/365e598d-e1ed-4265-bbbd-859985a00233) | CC0 | 1 |
| *Grus americana* | Whooping Crane | [Data from: Ontogenetic shifts from social to experiential learning drive avian migration timing](https://doi.org/10.5441/001/1.t23vm852) | CC0 | 8 |
| *Grus canadensis* | Sandhill Crane | [Data from: Study "Sandhill Cranes; Minnesota, USA"](https://doi.org/10.5441/001/1.650) | CC BY-NC 4.0 | 1 |
| *Grus grus* | Common Crane | [BirdMap Data - GPS tracking of Storks, Cranes and birds of prey, breeding in Northern and Eastern Europe](https://doi.org/10.15468/vnwmrx) | CC BY-NC 4.0 | 7 |
| *Grus grus* | Common Crane | [Data from: Study "1000 Cranes. Russia. Common Crane."](https://doi.org/10.5441/001/1.593) | CC BY 4.0 | 1 |
| *Grus nigricollis* | Black-necked Crane | [Data from: Study "Black-necked crane Bhutan (UWICE-MPIAB)"](https://doi.org/10.5441/001/1.601) | CC BY 4.0 | 8 |
| *Grus vipio* | White-naped Crane | [Data from: Study "White-naped crane Mongolia WSCC"](https://doi.org/10.5441/001/1.600) | CC BY-NC 4.0 | 4 |
| *Grus vipio* | White-naped Crane | [Data from: Study "1000 Cranes. Russia. Transbaikalia."](https://doi.org/10.5441/001/1.592) | CC BY 4.0 | 4 |
| *Gyps africanus* | White-backed Vulture | [Data from: Moving beyond curve-fitting: using complementary data to assess alternative explanations for long movements of three vulture spec](https://doi.org/10.5441/001/1.8c56f72s) | CC0 | 1 |
| *Gyps fulvus* | Griffon Vulture | [Data from: Moving beyond curve-fitting: using complementary data to assess alternative explanations for long movements of three vulture spec](https://doi.org/10.5441/001/1.8c56f72s) | CC0 | 6 |
| *Gyps fulvus* | Griffon Vulture | [Griffon Vulture (Gyps fulvus) movement in Serbia and neighbouring countries according to gps-tracker](https://doi.org/10.15468/uarkf5) | CC BY 4.0 | 2 |
| *Gyps himalayensis* | Himalayan Vulture | [Data from: Behavioural adaptations to flight into thin air](https://doi.org/10.5441/001/1.143v2p2k) | CC0 | 7 |
| *Haematopus ostralegus* | Eurasian Oystercatcher | [O_WESTERSCHELDE - Eurasian oystercatchers (Haematopus ostralegus, Haematopodidae) breeding in East Flanders (Belgium)](https://doi.org/10.5281/zenodo.10053702) | CC0 | 2 |
| *Haliaeetus albicilla* | White-tailed Eagle | [BirdMap Data - GPS tracking of Storks, Cranes and birds of prey, breeding in Northern and Eastern Europe](https://doi.org/10.15468/vnwmrx) | CC BY-NC 4.0 | 8 |
| *Haliaeetus leucocephalus* | Bald Eagle | [Data from: New York State bald eagle report 2010](https://doi.org/10.5441/001/1.s65q50j0) | CC0 | 6 |
| *Haliaeetus leucocephalus* | Bald Eagle | [Data from: Study "Bald Eagle (Haliaeetus leucocephalus) in the Pacific Northwest"](https://doi.org/10.5441/001/1.702) | CC BY-NC 4.0 | 2 |
| *Halichoerus grypus* | Atlantic Gray Seal | [Grey seals GPS telemetry in Molene Archipelago](https://doi.org/10.82144/5f44abaf) | CC BY-NC 4.0 | 8 |
| *Hippoglossus hippoglossus* | Atlantic Halibut | [Maritimes Conservation Network: St. Anns Bank Marine Protected Area (MPA) Acoustic Tracking Study](https://obis.org/dataset/735d8b98-5b8b-43eb-96f4-8bcbdfd97201) | CC BY 4.0 | 7 |
| *Hippoglossus hippoglossus* | Atlantic Halibut | [Maine Department of Marine Resources Atlantic Halibut Tagging](https://obis.org/dataset/d3640649-9beb-4986-842a-561254e31b8f) | CC BY 4.0 | 1 |
| *Hirundo rustica* | Barn Swallow | [Data from: Long-distance range expansion and rapid adjustment of migration in a newly established population of Barn Swallows breeding in Ar](https://doi.org/10.5441/001/1.rt00m81v) | CC0 | 8 |
| *Histriophoca fasciata* | Ribbon Seal | [Ribbon seal (Histriophoca fasciata) location data from a satellite telemetry tag (ptt id 57998) deployed in the Bering Sea from 2005-05-25 t](https://obis.org/dataset/cb42ce5d-ecbf-478e-8b94-9973efca7ee6) | CC0 | 1 |
| *Hydrobates pelagicus* | European Storm Petrel | [Data from: Partial migration in the Mediterranean storm petrel Hydrobates pelagicus melitensis](https://doi.org/10.5441/001/1.4h490c02) | CC BY-NC 4.0 | 1 |
| *Hydroprogne caspia* | Caspian Tern | [Data from: Paternal transmission of migration knowledge in a long-distance bird migrant](https://doi.org/10.5441/001/1.352qf1cv) | CC0 | 8 |
| *Ichthyaetus melanocephalus* | Mediterranean Gull | [MEDGULL_ANTWERPEN - Mediterranean gulls (Ichthyaetus melanocephalus, Laridae) breeding near Antwerp (Belgium)](https://doi.org/10.5281/zenodo.22108360) | CC0 | 8 |
| *Lanius collurio* | Red-backed Shrike | [Data from: Sex-specific difference in migration schedule as a precursor of protandry in a long-distance migratory bird](https://doi.org/10.5441/001/1.j71640kh) | CC0 | 2 |
| *Lanius collurio* | Red-backed Shrike | [Data from: Remarkably similar migration patterns between different red-backed shrike populations suggest that migration rather than breeding](https://doi.org/10.5441/001/1.4bt7365c) | CC0 | 6 |
| *Larus argentatus* | European Herring Gull | [Data from: Study "Herring Gulls (Larus Argentatus); Gilchrist; East Bay Island, Canada"](https://doi.org/10.5441/001/1.1r1s4v8d) | CC0 | 8 |
| *Larus armenicus* | Armenian Gull | [ARMENIAN_GULL - Armenian gulls (Larus armenicus, Laridae) breeding in Sevan National Park and Lake Arpi National Park (Armenia)](https://doi.org/10.5281/zenodo.21391781) | CC0 | 8 |
| *Larus fuscus* | Lesser Black-backed Gull | [Data from: True navigation in migrating gulls requires intact olfactory nerves](https://doi.org/10.5441/001/1.q986rc29) | CC0 | 8 |
| *Larus glaucescens* | Glaucous-winged Gull | [Tracking Data for Three Large-Bodied Gull Species and Hybrids (Larus spp.) (ver 2.0, March 2021)](https://doi.org/10.5066/P9FZ4OJW) | CC0 | 8 |
| *Larus hyperboreus* | Glaucous Gull | [Data from: First evidence of diverging migration and overwintering strategies in glaucous gulls (Larus hyperboreus) from the Canadian Arctic](https://doi.org/10.5441/001/1.tj948m64) | CC0 | 6 |
| *Larus hyperboreus* | Glaucous Gull | [Tracking Data for Three Large-Bodied Gull Species and Hybrids (Larus spp.) (ver 2.0, March 2021)](https://doi.org/10.5066/P9FZ4OJW) | CC0 | 2 |
| *Lepidochelys kempii* | Kemp's Ridley Sea Turtle | [Satellite tracking of rehabilitated juvenile loggerhead, green, and Kemp's ridley turtles in the northeastern USA](https://doi.org/10.82144/4517674b) | CC BY-NC 4.0 | 5 |
| *Lepidochelys kempii* | Kemp's Ridley Sea Turtle | [Movement patterns of Kemp’s ridley sea turtles in the northwestern Gulf of Mexico 2004-2007](https://doi.org/10.82144/8ea8f089) | CC BY-NC 4.0 | 3 |
| *Lepidochelys olivacea* | Olive Ridley Sea Turtle | [NMFS Turtle Tracking](https://doi.org/10.82144/a625ffd3) | CC BY-NC 4.0 | 6 |
| *Lepidochelys olivacea* | Olive Ridley Sea Turtle | [Post-nesting migrations of olive ridley sea turtles from the Pacific coast of Mexico](https://seamap.env.duke.edu/dataset/2421) | CC BY-NC 4.0 | 1 |
| *Lepidochelys olivacea* | Olive Ridley Sea Turtle | [Satellite tracking of female olive ridley sea turtles (Lepidochelys olivacea) nesting in the Wessel Islands, Northern Territory, 2005](https://obis.org/dataset/fe40f69a-3539-48b8-9836-4ccb91a89e56) | CC BY 4.0 | 1 |
| *Leptonychotes weddellii* | Weddell Seal | [The Retrospective Analysis of Antarctic Tracking (Standardised) Data from the Scientific Committee on Antarctic Research](https://obis.org/dataset/48cb8624-a221-47ed-9a6d-b99b0bb394e0) | CC BY 4.0 | 8 |
| *Lepus arcticus* | Arctic Hare | [Data from: Study "Arctic hare Alert - Argos tracking"](https://doi.org/10.5441/001/1.d5d912c4) | CC0 | 8 |
| *Lichia amia* | Leerfish | [Goukou Estuary fish tracking](https://doi.org/10.14286/aquya3) | CC BY 4.0 | 1 |
| *Limosa fedoa* | Marbled Godwit | [Tracking Data for Marbled Godwit (Limosa fedoa)](https://doi.org/10.5066/P9NORY48) | CC0 | 8 |
| *Limosa haemastica* | Hudsonian Godwit | [Data from: Compensation for wind drift prevails for a shorebird on a long-distance, transoceanic flight](https://doi.org/10.5441/001/1.t81488n5) | CC0 | 8 |
| *Limosa lapponica* | Bar-tailed Godwit | [Tracking Data for Bar-tailed Godwits (Limosa lapponica)](https://doi.org/10.5066/P9A9BYQW) | CC0 | 8 |
| *Limosa limosa* | Black-tailed Godwit | [Data from: When Siberia came to The Netherlands: the response of continental black-tailed godwits to a rare spring weather event](https://doi.org/10.5441/001/1.m3b75054) | CC0 | 8 |
| *Lobodon carcinophaga* | Crabeater Seal | [The Retrospective Analysis of Antarctic Tracking (Standardised) Data from the Scientific Committee on Antarctic Research](https://obis.org/dataset/48cb8624-a221-47ed-9a6d-b99b0bb394e0) | CC BY 4.0 | 8 |
| *Loxodonta africana* | African Bush Elephant | [Data from: Elliptical Time-Density model to estimate wildlife utilization distributions](https://doi.org/10.5441/001/1.f321pf80) | CC0 | 1 |
| *Loxodonta africana* | African Bush Elephant | [Data from: Fine-scale tracking of ambient temperature and movement reveals shuttling behavior of elephants to water](https://doi.org/10.5441/001/1.403h24q5) | CC0 | 3 |
| *Loxodonta africana* | African Bush Elephant | [Data from: Study "African elephants in Etosha National Park (data from Tsalyuk et al. 2018)"](https://doi.org/10.5441/001/1.3nj3qj45_2) | CC BY-NC 4.0 | 1 |
| *Luscinia calliope* | Siberian Rubythroat | [Data from: Study "Siberian rubythroat tracking from Qinghai, China"](https://doi.org/10.5441/001/1.333) | CC0 | 8 |
| *Lutjanus analis* | Mutton Snapper | [Turks and Caicos Acoustic Telemetry (TCAT) Network](https://doi.org/10.14286/v2f1md) | CC BY 4.0 | 1 |
| *Lycalopex culpaeus* | Culpeo | [Data from: A pilot study on the home range and movement patterns of the Andean Fox Lycalopex culpaeus (Molina, 1782) in Cotopaxi National Pa](https://doi.org/10.5441/001/1.1q2c075p) | CC0 | 1 |
| *Lynx rufus* | Bobcat | [Data from: Study "Illinois white-tailed deer and predators"](https://doi.org/10.5441/001/1.649) | CC BY-NC 4.0 | 2 |
| *Lynx rufus* | Bobcat | [Data from: Study "GPS tracking of bobcats and coyotes in northern Washington"](https://doi.org/10.5441/001/1.gm93267b) | CC0 | 4 |
| *Mareca penelope* | Eurasian Wigeon | [Data from: Study "Eurasian wigeon (Mareca penelope) Netherlands Lithuania 2018-2019"](https://doi.org/10.5441/001/1.dv5mm289) | CC0 | 3 |
| *Megaptera novaeangliae* | Humpback Whale | [The Retrospective Analysis of Antarctic Tracking (Standardised) Data from the Scientific Committee on Antarctic Research](https://obis.org/dataset/48cb8624-a221-47ed-9a6d-b99b0bb394e0) | CC BY 4.0 | 8 |
| *Melanitta americana* | Black Scoter | [Tracking Data for Black Scoters (Melanitta americana)](https://doi.org/10.5066/P93EF3TH) | CC0 | 8 |
| *Melanitta perspicillata* | Surf Scoter | [Tracking Data for Surf Scoters (Melanitta perspicillata)](https://doi.org/10.5066/P9LUFGEF) | CC0 | 8 |
| *Mergus merganser* | Common Merganser | [Data from: Post-fledging movements of juvenile common mergansers (Mergus merganser) in Alaska as inferred by satellite telemetry](https://doi.org/10.5441/001/1.3gc013f3) | CC0 | 8 |
| *Mesoplodon densirostris* | Blainville's Beaked Whale | [Blainville's beaked whale (Mesoplodon densirostris) location data from a satellite telemetry tag (ptt id 94821) deployed in the Hawaiian Isl](https://obis.org/dataset/6dac6f7c-ff71-40de-97ed-bdc4189e91a1) | CC0 | 1 |
| *Milvus migrans* | Black Kite | [Data from: Black kites of different age and sex show similar avoidance responses to wind turbines during migration](https://doi.org/10.5441/001/1.23n2m412) | CC0 | 3 |
| *Milvus milvus* | Red Kite | [Data from: Study "Milvus_milvus_Soaring_over_Adriatic_sea"](https://doi.org/10.5441/001/1.300) | CC0 | 8 |
| *Mirounga leonina* | Southern Elephant Seal | [IMOS Animal Tracking Facility - Near-realtime seal activity in the southern ocean - Campaign: ct190](https://obis.org/dataset/247addc1-acbf-4de6-8263-8d96c4f9671c) | CC BY 4.0 | 1 |
| *Mirounga leonina* | Southern Elephant Seal | [The Retrospective Analysis of Antarctic Tracking (Standardised) Data from the Scientific Committee on Antarctic Research](https://obis.org/dataset/48cb8624-a221-47ed-9a6d-b99b0bb394e0) | CC BY 4.0 | 6 |
| *Mirounga leonina* | Southern Elephant Seal | [IMOS Animal Tracking Facility - Near-realtime seal activity in the southern ocean - Campaign: ct189](https://obis.org/dataset/92b0080d-1b23-4ed9-9a31-ae1197ce131f) | CC BY 4.0 | 1 |
| *Mobula birostris* | Giant Manta Ray | [MANGA - (Tag) Habitat use of oceanic manta rays](https://obis.org/dataset/bba874cd-919e-4e4c-86c7-c69aa38ad4a7) | CC BY 4.0 | 2 |
| *Monodon monoceros* | Narwhal | [Future seasonal changes in habitat for Arctic whales during predicted ocean warming](https://doi.org/10.5061/dryad.tqjq2bw2c) | CC0 | 8 |
| *Morone saxatilis* | Striped Bass | [Striped Bass tagging in PEI](https://obis.org/dataset/1e8788a5-70bc-46e7-9f4f-53e6f7cedb52) | CC BY 4.0 | 1 |
| *Morone saxatilis* | Striped Bass | [/ACADIA Minas Passage of the Bay of Fundy fish Acoustic Telemetry](https://obis.org/dataset/b1ac5f36-3546-4bcf-942c-75032472290d) | CC BY 4.0 | 7 |
| *Morus bassanus* | Northern Gannet | [Data from: HPAIV outbreak triggers short‐term colony connectivity in a seabird metapopulation](https://doi.org/10.5441/001/1.607) | CC BY-NC 4.0 | 6 |
| *Morus bassanus* | Northern Gannet | [Data from: Strong breeding colony fidelity in northern gannets following high pathogenicity avian influenza HPAIV outbreak](https://doi.org/10.5441/001/1.608) | CC BY 4.0 | 1 |
| *Morus bassanus* | Northern Gannet | [Data from: Changes in behaviour drive inter‐annual variability in the at‐sea distribution of northern gannets](https://doi.org/10.5441/001/1.30r98tb3) | CC BY 4.0 | 1 |
| *Mycteria americana* | Wood Stork | [Data from: Study "Wood stork (Mycteria americana) Southeastern US 2004–2019"](https://doi.org/10.5441/001/1.r0h6725k) | CC0 | 3 |
| *Mycteria americana* | Wood Stork | [Data from: Study "NC Wood Stork Tracking"](https://doi.org/10.5441/001/1.303) | CC0 | 2 |
| *Myoxocephalus scorpius* | Short-spined Sea Scorpion | [Maritimes Conservation Network: St. Anns Bank Marine Protected Area (MPA) Acoustic Tracking Study](https://obis.org/dataset/735d8b98-5b8b-43eb-96f4-8bcbdfd97201) | CC BY 4.0 | 1 |
| *Neochen jubata* | Orinoco Goose | [Data from: East with the night—longitudinal migration of the Orinoco Goose between Manú National Park, Peru and the Llanos de Moxos, Bolivia](https://doi.org/10.5441/001/1.ct8sk835) | CC0 | 2 |
| *Neophoca cinerea* | Australian Sea Lion | [IMOS - AATAMS Facility Satellite Relay Tagging Program - Satellite tracking of pinnipeds - Delayed mode data, 2007-2017](https://obis.org/dataset/7dd348df-5e3b-4b37-8758-7a01e1234555) | CC BY-NC 4.0 | 8 |
| *Neophron percnopterus* | Egyptian Vulture | [Data from: Satellite tracking a wide‐ranging endangered vulture species to target conservation actions in the Middle East and East Africa](https://doi.org/10.5441/001/1.385gk270) | CC0 | 8 |
| *Ninox japonica* | Northern Boobook | [Data from: Case Report: Long-distance overwater migration of the Northern Boobook, Ninox japonica, revealed by year-round GPS tracking](https://doi.org/10.5441/001/1.745) | CC BY 4.0 | 1 |
| *Notorynchus cepedianus* | Broadnose Sevengill Shark | [Shark Spotters shark tracking](https://doi.org/10.14286/mxy7zz) | CC BY 4.0 | 7 |
| *Numenius americanus* | Long-billed Curlew | [Tracking Data for Long-billed Curlews (Numenius americanus)](https://doi.org/10.5066/P9Q85XOM) | CC0 | 7 |
| *Numenius americanus* | Long-billed Curlew | [Data from: Study "Full annual cycle movements of Long-billed Curlews breeding in Montana USA (Boyce SBCI)"](https://doi.org/10.5441/001/1.698) | CC BY-NC 4.0 | 1 |
| *Numenius arquata* | Eurasian Curlew | [CURLEW_VLAANDEREN - Eurasian curlews (Numenius arquata, Scolopacidae) breeding in Flanders (Belgium)](https://doi.org/10.5281/zenodo.24005684) | CC0 | 7 |
| *Numenius madagascariensis* | Eastern Curlew | [Tracking of Far Eastern Curlew (Numenius madagascariensis) along the East Asian-Australasian Flyway (EAAF) (2017-2021)](https://obis.org/dataset/8e323d59-ae6c-4b62-840e-8f6eb68e40ed) | CC BY-NC 4.0 | 3 |
| *Numenius madagascariensis* | Eastern Curlew | [Data from: Study "Full annual cycle tracking of Far Eastern Curlew (Numenius madagascariensis)"](https://doi.org/10.5441/001/1.v8r49083) | CC0 | 5 |
| *Numenius phaeopus* | Whimbrel | [Tracking Data for Whimbrels (Numenius phaeopus) (ver 2.0, May 2021)](https://doi.org/10.5066/P978PX2X) | CC0 | 8 |
| *Nyctalus noctula* | Common Noctule | [Data from: Bats surf storm fronts during spring migration](https://doi.org/10.5441/001/1.319) | CC BY 4.0 | 7 |
| *Oceanodroma leucorhoa* | Leach's Storm-Petrel | [Data from: Study "Leach's storm-petrel GPS - Baccalieu Is. - Atlantic Canada - 2016-2023"](https://doi.org/https://doi.org/10.5441/001/1.757) | CC BY 4.0 | 2 |
| *Oceanodroma leucorhoa* | Leach's Storm-Petrel | [Data from: Study "Leach's storm-petrel GPS - Bon Portage Is. - Atlantic Canada - 2017-2022"](https://doi.org/https://doi.org/10.5441/001/1.759) | CC BY 4.0 | 1 |
| *Oceanodroma leucorhoa* | Leach's Storm-Petrel | [Data from: Study "Leach's storm-petrel GPS - Gull Is. (Witless Bay) - Atlantic Canada - 2016-2023"](https://doi.org/https://doi.org/10.5441/001/1.761) | CC BY 4.0 | 5 |
| *Oceanodroma monorhis* | Swinhoe's Storm Petrel | [Data from: Diverse foraging strategies of breeding Swinhoe's Storm-Petrel in the productive marginal sea of Northwest Pacific](https://doi.org/10.5441/001/1.306) | CC0 | 7 |
| *Odobenus rosmarus* | Walrus | [Tracking Data for Pacific Walrus (Odobenus rosmarus divergens)](https://doi.org/10.5066/F7FQ9TP6) | CC0 | 8 |
| *Odocoileus hemionus* | Mule Deer | [Data from: Study "Wyoming Sublette Mule Deer (2018-2020)"](https://doi.org/10.5441/001/1.708) | CC0 | 7 |
| *Odocoileus hemionus* | Mule Deer | [Data from: Study "Bighorn sheep and mule deer in Wyoming (2019-2020)"](https://doi.org/10.5441/001/1.703) | CC BY-NC 4.0 | 1 |
| *Oenanthe oenanthe* | Northern Wheatear | [Data from: Prolonged stopover duration characterises migration strategy and constraints of a long-distant migrant songbird](https://doi.org/10.5441/001/1.nn55rh75) | CC0 | 7 |
| *Oncorhynchus kisutch* | Coho Salmon | [Raby Coho Salmon Tagging](https://doi.org/10.14286/duc6mu) | CC BY 4.0 | 1 |
| *Oncorhynchus mykiss* | Rainbow Trout | [Kintama 2004-2011 tags](https://doi.org/10.14286/wrwubr) | CC BY 4.0 | 1 |
| *Oncorhynchus nerka* | Sockeye Salmon | [OTN Canada Pacific Sockeye Salmon Tagging Project 2](https://doi.org/10.14286/bjkpp5) | CC BY 4.0 | 2 |
| *Oncorhynchus nerka* | Sockeye Salmon | [Raby Coho Salmon Tagging](https://doi.org/10.14286/duc6mu) | CC BY 4.0 | 4 |
| *Oncorhynchus tshawytscha* | Chinook Salmon | [Macfarlane Tags](https://obis.org/dataset/09cdf873-9da4-4c08-89ed-56ceff622aac) | CC BY 4.0 | 2 |
| *Oncorhynchus tshawytscha* | Chinook Salmon | [Mortality, Movements, and Migration Timing of Age-0 Cowichan Chinook Salmon Tagged in the Southern Gulf Islands in Fall 2017](https://doi.org/10.14286/taxwpz) | CC BY 4.0 | 6 |
| *Oreoscoptes montanus* | Sage Thrasher | [Data from: Migratory, molting, and overwintering strategies of sagebrush-associated songbirds are diverse and flexible](https://doi.org/https://doi.org/10.5441/001/1.749) | CC0 | 7 |
| *Ovis canadensis* | Bighorn Sheep | [Data from: Study "GPS tracking of ungulates in Utah by UDWR (2019-2020)"](https://doi.org/10.5441/001/1.711) | CC0 | 2 |
| *Pachyptila turtur* | Fairy Prion | [Tracking of fairy prions (Pachyptila vittata) from colony on cliffs by Dunedin city (Graeme Loh study colony), New Zealand (2011-2012)](https://obis.org/dataset/f9676f6f-2d00-4c1c-bb4b-fba2f44acdb3) | CC BY-NC 4.0 | 3 |
| *Pachyptila turtur* | Fairy Prion | [Year-round at-sea movements of fairy prions (Pachyptila turtur)  from Kanowna Island, Bass Strait, south-eastern Australia (2017-2020)](https://obis.org/dataset/ca9998bc-b371-423c-a73e-de2e9e127b96) | CC BY-NC 4.0 | 1 |
| *Pachyptila vittata* | Broad-billed Prion | [Tracking of broad-billed prions using geolocaters from colony on Rangatira Island, New Zealand (2012-13)](https://obis.org/dataset/5bf5de80-ff22-420c-8ad1-dd252411cf88) | CC BY-NC 4.0 | 1 |
| *Pandion haliaetus* | Osprey | [BirdMap Data - GPS tracking of Storks, Cranes and birds of prey, breeding in Northern and Eastern Europe](https://doi.org/10.15468/vnwmrx) | CC BY-NC 4.0 | 4 |
| *Pandion haliaetus* | Osprey | [Data from: Fall migration routes, timing, and wintering sites of North American ospreys as determined by satellite telemetry](https://doi.org/10.5441/001/1.sv6335t3) | CC0 | 4 |
| *Panthera pardus* | Leopard | [Data from: Repatriating leopards into novel landscapes of a South African province](https://doi.org/10.5441/001/1.s6r7r28b) | CC0 | 1 |
| *Pelecanoides urinatrix* | Common Diving Petrel | [Common Diving petrel  (Pelecanoides urinatrix) tracking from Kauwahaia Island and Burgess Island near Auckland, New Zealand (2010-2012)](https://obis.org/dataset/1709e714-6737-4a78-a812-696671d4f734) | CC BY-NC 4.0 | 7 |
| *Pelecanoides urinatrix* | Common Diving Petrel | [Tracking the common diving petrel (Pelecanoides urinatrix) from 3 sites in the Southern Ocean (2016-2019)](http://dx.doi.org/10.1098/rsos.200670) | CC BY 4.0 | 1 |
| *Pelecanus occidentalis* | Brown Pelican | [Data from: Annual-cycle movement patterns of Eastern Brown Pelicans from the northern end of their breeding range](https://doi.org/https://doi.org/10.5441/001/1.715) | CC0 | 3 |
| *Pelecanus occidentalis* | Brown Pelican | [Data from: Influence of density-dependent competition on foraging and migratory behavior of a subtropical colonial seabird](https://doi.org/10.5441/001/1.7856r086) | CC BY-NC 4.0 | 5 |
| *Pelecanus onocrotalus* | Great White Pelican | [Data from: Landscape-dependent time versus energy optimisations in pelicans migrating through a large ecological barrier](https://doi.org/10.5441/001/1.hs79pk45) | CC0 | 1 |
| *Pernis apivorus* | European Honey Buzzard | [Data from: Study "GPS tracking of honey buzzards in Finland"](https://doi.org/10.5441/001/1.335) | CC BY-NC 4.0 | 8 |
| *Phalacrocorax pelagicus* | Pelagic Cormorant | [Tracking Data for Pelagic Cormorants (Phalacrocorax pelagicus)](https://doi.org/10.5066/P9Y5PQY3) | CC0 | 6 |
| *Phoca largha* | Spotted Seal | [Spotted seal (Phoca largha) location data from a satellite telemetry tag (ptt id 58002) deployed in the Bering Sea, and the Chukchi Sea from](https://obis.org/dataset/58dec0af-c81c-4ee3-a399-a2f82932afd7) | CC0 | 1 |
| *Phoca vitulina* | Harbor Seal | [Harbor seal (Phoca vitulina) location data from a satellite telemetry tag (ptt id 41820) deployed in the Gulf of Alaska from 2004-08-30 to 2](https://obis.org/dataset/71476f3b-01b0-4d49-8c49-e4d8c434926c) | CC0 | 1 |
| *Phoca vitulina* | Harbor Seal | [Harbour seals GPS telemetry in Baie du Mont Saint-Michel](https://doi.org/10.82144/368dd287) | CC BY-NC 4.0 | 1 |
| *Phoca vitulina* | Harbor Seal | [Harbour seals GPS telemetry in Baie de Somme](https://doi.org/10.82144/eb843ffc) | CC BY-NC 4.0 | 3 |
| *Phoca vitulina* | Harbor Seal | [Harbour seals GPS telemetry in Baie des Veys](https://doi.org/10.82144/16117226) | CC BY-NC 4.0 | 2 |
| *Phocarctos hookeri* | New Zealand Sea Lion | [New Zealand sea lion (Phocarctos hookeri) movement and dive data - Campbell Island/Motu Ihupuku, New Zealand (2012-2015)](https://doi.org/10.25959/70ZV-VS11) | CC BY 4.0 | 8 |
| *Phocoena phocoena* | Harbor Porpoise | [Duke Harbor Porpoise Tracking](https://doi.org/10.82144/61f6583a) | CC BY-NC 4.0 | 8 |
| *Phoebastria immutabilis* | Laysan Albatross | [Tern Island Albatrosses - 1999](https://doi.org/10.82144/ab0fa19c) | CC BY-NC 4.0 | 5 |
| *Phoebastria immutabilis* | Laysan Albatross | [Tern Island Albatrosses - 1998](https://doi.org/10.82144/bebc38c7) | CC BY-NC 4.0 | 3 |
| *Phoebastria irrorata* | Waved Albatross | [Data from: The Environmental-Data Automated Track Annotation (Env-DATA) System: Linking animal tracks with environmental data](https://doi.org/10.5441/001/1.3hp3s250) | CC0 | 8 |
| *Phoebastria nigripes* | Black-footed Albatross | [Tern Island Albatrosses - 1998](https://doi.org/10.82144/bebc38c7) | CC BY-NC 4.0 | 5 |
| *Phoebastria nigripes* | Black-footed Albatross | [Tern Island Albatrosses - 1999](https://doi.org/10.82144/ab0fa19c) | CC BY-NC 4.0 | 3 |
| *Phoebetria fusca* | Sooty Albatross | [The Retrospective Analysis of Antarctic Tracking (Standardised) Data from the Scientific Committee on Antarctic Research](https://obis.org/dataset/48cb8624-a221-47ed-9a6d-b99b0bb394e0) | CC BY 4.0 | 8 |
| *Phoebetria palpebrata* | Light-mantled Albatross | [The Retrospective Analysis of Antarctic Tracking (Standardised) Data from the Scientific Committee on Antarctic Research](https://obis.org/dataset/48cb8624-a221-47ed-9a6d-b99b0bb394e0) | CC BY 4.0 | 8 |
| *Phylloscopus sibillatrix* | Wood Warbler | [Data from: Loop-migration and non-breeding locations of British breeding Wood Warblers Phylloscopus sibilatrix](https://doi.org/10.5441/001/1.kg7732nb) | CC0 | 4 |
| *Phylloscopus sibillatrix* | Wood Warbler | [Data from: Autumn migration and wintering site of a wood warbler Phylloscopus sibilatrix breeding in Denmark identified using geolocation](https://doi.org/10.5441/001/1.5jp8mq2v) | CC BY-NC 4.0 | 1 |
| *Physeter macrocephalus* | Sperm Whale | [BOEM Sperm Whale Seismic Study (SWSS) S-Tag Argos Telemetry](https://doi.org/10.82144/e7ae4779) | CC BY 4.0 | 8 |
| *Platalea leucorodia* | Eurasian Spoonbill | [SPOONBILL_VLAANDEREN - Eurasian spoonbills (Platalea leucorodia, Threskiornithidae) in Flanders (Belgium)](https://doi.org/10.5281/zenodo.23103735) | CC0 | 8 |
| *Platichthys flesus* | European Flounder | [2015_DIJLE - Acoustic telemetry data for five fish species in the Dijle river (Belgium)](https://doi.org/10.14284/430) | CC0 | 2 |
| *Pluvialis squatarola* | Black-bellied Plover | [Data from: Migration routes and strategies of Grey Plovers (Pluvialis squatarola) on the East Atlantic Flyway as revealed by satellite track](https://doi.org/10.5441/001/1.vv0ft02m) | CC0 | 8 |
| *Polysticta stelleri* | Steller's Eider | [Data from: Breeding and moulting locations and migration patterns of the Atlantic population of Steller's eiders Polysticta stelleri as dete](https://doi.org/10.5441/001/1.2k536j54) | CC0 | 8 |
| *Prionace glauca* | Blue Shark | [OTN NS Blue Shark Tracking](https://obis.org/dataset/78bf6b7f-555c-4bf7-8d81-a766c5bc736e) | CC BY 4.0 | 2 |
| *Procellaria aequinoctialis* | White-chinned Petrel | [The Retrospective Analysis of Antarctic Tracking (Standardised) Data from the Scientific Committee on Antarctic Research](https://obis.org/dataset/48cb8624-a221-47ed-9a6d-b99b0bb394e0) | CC BY 4.0 | 8 |
| *Progne subis* | Purple Martin | [Data from: Determining fine-scale migratory connectivity and habitat selection for a migratory songbird by using new GPS technology](https://doi.org/10.5441/001/1.5q5gn84d) | CC BY 4.0 | 8 |
| *Protonotaria citrea* | Prothonotary Warbler | [Data from: Concentration of a widespread breeding population in few critically important nonbreeding areas: migratory connectivity in the Pr](https://doi.org/10.5441/001/1.j8s36d40) | CC0 | 8 |
| *Prunella modularis* | Dunnock | [Data from: Are movements of day- and night-time passerine migrants as different as day and night?](https://doi.org/10.5441/001/1.675pd8k5) | CC0 | 4 |
| *Pseudorca crassidens* | False Killer Whale | [False killer whale (Pseudorca crassidens) location data from a satellite telemetry tag (ptt id 85590) deployed in the Hawaiian Islands Humpb](https://obis.org/dataset/65a2c0ef-574f-49a1-a5af-77dd32f7cf98) | CC0 | 1 |
| *Pterodroma cervicalis* | White-necked Petrel | [Tracking 21 White-necked Petrels (Pterodroma cervicalis) from Phillip Island (Norfolk Island), Tasman Sea (2019)](https://obis.org/dataset/2786a328-5d83-458d-ba7f-96e055f4432e) | CC BY-NC 4.0 | 8 |
| *Pterodroma externa* | Juan Fernandez Petrel | [Data from: Dispersive migration of breeding Juan Fernández Petrels Pterodroma externa across the eastern Pacific Ocean and overlap with trop](https://doi.org/10.5441/001/1.733) | CC0 | 7 |
| *Pterodroma hasitata* | Black-capped Petrel | [Data from: Study "Satellite tracking of black-capped petrels, 2019"](https://doi.org/10.5441/001/1.0786vv78) | CC0 | 8 |
| *Pterodroma lessonii* | White-headed Petrel | [Tracking white-headed petrels (Pterodroma lessoni) in the Southern Ocean from Adams Island, New Zealand (2011-2014)](https://obis.org/dataset/d1ac76ec-bba6-4eaa-9de7-464d6b3617c9) | CC BY-NC 4.0 | 7 |
| *Pterodroma lessonii* | White-headed Petrel | [Geolocation tracking of white-headed petrels (Pterodroma lessonii) on Auckland Islands 2011-14](https://obis.org/dataset/65e22bb0-846a-4632-ae76-0e8e1bc2adc3) | CC BY-NC 4.0 | 1 |
| *Pterodroma longirostris* | Stejneger's Petrel | [Data from: Trans-equatorial migration links oceanic frontal habitats across the Pacific Ocean: year-round movements and foraging activity of](https://doi.org/10.5441/001/1.301) | CC0 | 8 |
| *Pterodroma magentae* | Magenta Petrel | [Tracks of breeding and non-breeding Chatham Island taiko (Pterodroma magentae) from Chatham Islands New Zealand (2008 - 2012)](https://obis.org/dataset/af015774-471e-4e5f-a061-50e0a74c4bb7) | CC BY-NC 4.0 | 8 |
| *Pterodroma mollis* | Soft-plumaged Petrel | [Soft-plumaged Petrel (Pterodroma mollis) tracking from Antipodes Island, New Zealand (2011-2013)](https://obis.org/dataset/8343e123-3d71-4b8e-a112-06fcc27598cc) | CC BY-NC 4.0 | 8 |
| *Pteropus lylei* | Lyle's Flying Fox | [Data from: Pteropus lylei primarily forages in residential areas in Kandal, Cambodia](https://doi.org/10.5441/001/1.j25661td) | CC0 | 1 |
| *Puffinus assimilis* | Little Shearwater | [Little shearwater (Puffinus assimilis haurakiensis) geolocation tracking from Burgess Island, Mokohinau Group, Hauraki Gulf, New Zealand (20](https://obis.org/dataset/e839da1a-847c-4a51-9692-b65640e9d51f) | CC BY-NC 4.0 | 8 |
| *Puffinus bulleri* | Buller's Shearwater | [Tracking of Buller's shearwaters adults from Aorangi Island, Poor Knights, from March 2011 to February 2013.](https://obis.org/dataset/5771dcc0-6676-4bc3-a622-1dac9010876f) | CC BY-NC 4.0 | 4 |
| *Puffinus gavia* | Fluttering Shearwater | [Tracking of fluttering shearwaters (Puffinus gavia) from Mokohinau Islands, Hauraki Gulf, New Zealand (2011-12) using geolocaters](https://obis.org/dataset/49c38017-decf-4e04-8c1a-0a54fd3fa0e9) | CC BY-NC 4.0 | 1 |
| *Puffinus griseus* | Sooty Shearwater | [Sooty shearwater (Puffinus griseus) tracking from Kauwahaia Island, New Zealand (2010-2012)](https://obis.org/dataset/f1ccdf97-4d0b-4821-8661-688a260cadd0) | CC BY-NC 4.0 | 3 |
| *Puffinus tenuirostris* | Short-tailed Shearwater | [Tracking of Short-tailed shearwaters, Southern Ocean, Australia (2010 - 2012)](https://obis.org/dataset/a3e8280e-fc7d-495d-9b76-ded6e8943300) | CC BY 4.0 | 5 |
| *Puffinus yelkouan* | Yelkouan Shearwater | [Data from: Pre-laying movements of Yelkouan Shearwaters (Puffinus yelkouan) in the Central Mediterranean [2016-2017]](https://doi.org/10.5441/001/1.td50n8q0) | CC BY-NC 4.0 | 6 |
| *Puffinus yelkouan* | Yelkouan Shearwater | [Data from: Productivity changes in the Mediterranean Sea drive foraging movements of yelkouan shearwater Puffinus yelkouan from the core of ](https://doi.org/10.5441/001/1.k49p9t60) | CC0 | 2 |
| *Puma concolor* | Cougar | [Data from: Study "Olympic Cougar Project"](https://doi.org/10.5441/001/1.716) | CC BY-NC 4.0 | 5 |
| *Puma concolor* | Cougar | [Study "GPS tracking of cougars in Utah by UDWR (2019-2020)"](https://doi.org/10.5441/001/1.712) | CC0 | 3 |
| *Pygoscelis adeliae* | Adelie Penguin | [The Retrospective Analysis of Antarctic Tracking (Standardised) Data from the Scientific Committee on Antarctic Research](https://obis.org/dataset/48cb8624-a221-47ed-9a6d-b99b0bb394e0) | CC BY 4.0 | 8 |
| *Rachycentron canadum* | Cobia | [COBREPRO Tags- Cobia reproduction in Florida](https://obis.org/dataset/6225c11a-a79f-41f9-90e2-89cb75eb16e1) | CC BY 4.0 | 6 |
| *Rallus aquaticus* | Water Rail | [Data from: Migratory and breeding behaviour of Water Rails Rallus aquaticus in east-central Scotland revealed by geolocators](https://doi.org/10.5441/001/1.735) | CC BY 4.0 | 6 |
| *Rangifer tarandus* | Reindeer | [GPS Tracking Data for Caribou (Rangifer tarandus granti) from the Nelchina Herd, Alaska, 1999-2002](https://doi.org/10.5066/P1365EPK) | CC0 | 8 |
| *Rhincodon typus* | Whale Shark | [ECOCEAN Western Australia Whale Shark Tracking](https://doi.org/10.15468/raejtm) | CC BY 4.0 | 5 |
| *Rhincodon typus* | Whale Shark | [ECOCEAN Maldives Whale Shark Tracking](https://doi.org/10.15468/azbagg) | CC BY 4.0 | 1 |
| *Rhincodon typus* | Whale Shark | [ECOCEAN Christmas Island Whale Shark Tracking](https://doi.org/10.15468/umwxmm) | CC BY 4.0 | 1 |
| *Rhincodon typus* | Whale Shark | [Sightings and tracking of  Whale Sharks (Rhincodon typus) in the Coral Sea (2007-2024)](https://obis.org/dataset/538763eb-b436-414b-b353-df94b40187a1) | CC BY 4.0 | 1 |
| *Rhinoptera bonasus* | Cownose Ray | [BTSNP Tags and Array- Natal philopatry in blacktip sharks](https://obis.org/dataset/c5e06e5d-7775-4df2-a24f-18babe51fc28) | CC BY 4.0 | 3 |
| *Rutilus rutilus* | Roach | [2014_DEMER - Acoustic telemetry data for four fish species in the Demer river (Belgium)](https://doi.org/10.14284/432) | CC0 | 1 |
| *Rynchops niger* | Black Skimmer | [Data from: Trans-Andean and divergent migration of Black Skimmers (Rynchops niger cinerascens) from the Peruvian Amazon](https://doi.org/10.5441/001/1.bs0s09c8) | CC0 | 5 |
| *Salmo salar* | Atlantic Salmon | [Cape Breton Highlands National Park salmon tracking](https://obis.org/dataset/d2cb6c21-b506-41fe-9017-eb22086b191c) | CC BY 4.0 | 5 |
| *Salmo salar* | Atlantic Salmon | [NS Southern Upland Salmon Tagging](https://doi.org/10.14286/jsxvro) | CC BY 4.0 | 1 |
| *Salmo salar* | Atlantic Salmon | [St. Mary's River Salmon Tracking](https://obis.org/dataset/8e6bb676-f180-4bbb-97ba-5911d7661b07) | CC BY 4.0 | 2 |
| *Salmo trutta* | Brown Trout | [NS Southern Upland Salmon Tagging](https://doi.org/10.14286/jsxvro) | CC BY 4.0 | 3 |
| *Sarcoramphus papa* | King Vulture | [Data from: Scouts vs usurpers: alternative foraging strategies facilitate coexistence between Neotropical cathartid vultures](https://doi.org/10.5441/001/1.320) | CC0 | 3 |
| *Saxicola rubetra* | Whinchat | [Data from: Weak migratory connectivity, loop migration and multiple non-breeding site use in British breeding Whinchats Saxicola rubetra](https://doi.org/10.5441/001/1.4c7h5d1g) | CC0 | 8 |
| *Scolopax minor* | American Woodcock | [Data from: Migration phenology and patterns of American woodcock in central North America derived using satellite telemetry](https://doi.org/10.5441/001/1.8764q39q) | CC0 | 8 |
| *Scomber scombrus* | Atlantic Mackerel | [Mackerel tracking in the Northwest Arm](https://obis.org/dataset/c51fe836-b5e8-4880-9cc2-4a83bc7593b7) | CC BY 4.0 | 3 |
| *Scomber scombrus* | Atlantic Mackerel | [Quoddy Region Pelagics Telemetry](https://obis.org/dataset/a390823a-2a59-4680-9f42-c34af84eeae8) | CC BY 4.0 | 4 |
| *Scomber scombrus* | Atlantic Mackerel | [Mackerel tracking in the Northwest Arm](https://obis.org/dataset/7741afee-3e40-4a03-ad21-69f62b0c908d) | CC BY 4.0 | 1 |
| *Seiurus aurocapilla* | Ovenbird | [Data from: Miniaturized GPS tags identify non-breeding territories of a small breeding migratory songbird](https://doi.org/10.5441/001/1.h43t9j6b) | CC0 | 4 |
| *Silurus glanis* | Wels Catfish | [2014_DEMER - Acoustic telemetry data for four fish species in the Demer river (Belgium)](https://doi.org/10.14284/432) | CC0 | 1 |
| *Silurus glanis* | Wels Catfish | [2015_DIJLE - Acoustic telemetry data for five fish species in the Dijle river (Belgium)](https://doi.org/10.14284/430) | CC0 | 1 |
| *Somateria fischeri* | Spectacled Eider | [Data from: At-sea distribution of spectacled eiders: a 120-year-old mystery resolved](https://doi.org/10.5441/001/1.kq7t609j) | CC0 | 8 |
| *Somateria mollissima* | Common Eider | [Data from: Re-colonization by common eiders (Somateria mollissima) in the Aleutian Archipelago following removal of introduced arctic foxes ](https://doi.org/10.5441/001/1.s528h83q) | CC0 | 8 |
| *Somateria spectabilis* | King Eider | [Data from: Study "King Eider Alaska (UAF / USGS)"](https://doi.org/10.5441/001/1.339) | CC0 | 5 |
| *Somateria spectabilis* | King Eider | [Satellite telemetry of King Eiders from northern Alaska 2002-2009](https://doi.org/10.82144/0c57670b) | CC BY-NC 4.0 | 3 |
| *Spatula discors* | Blue-winged Teal | [Tracking Data for Blue-winged Teal (Anas discors)](https://doi.org/10.5066/P9Z9BA9F) | CC0 | 8 |
| *Sphyrna lewini* | Scalloped Hammerhead | [Great and Scalloped hammerhead sharks tracking study, Exmouth Gulf and Great Barrier Reef, Australia (2016-2018)](https://obis.org/dataset/c9d0624e-0bf4-4044-a828-9a25e81cf587) | CC BY-NC 4.0 | 3 |
| *Sphyrna mokarran* | Great Hammerhead | [WAMSI Node 3.2.1 - Diversity, abundance and habitat utilisation of sharks and rays, Ningaloo Marine Park, Western Australia (2007-2009) - tr](https://obis.org/dataset/2d66275a-72b3-49cf-bd5d-974a53477f20) | CC BY-NC 4.0 | 1 |
| *Sphyrna mokarran* | Great Hammerhead | [BTSNP Tags and Array- Natal philopatry in blacktip sharks](https://obis.org/dataset/c5e06e5d-7775-4df2-a24f-18babe51fc28) | CC BY 4.0 | 2 |
| *Sphyrna mokarran* | Great Hammerhead | [Great and Scalloped hammerhead sharks tracking study, Exmouth Gulf and Great Barrier Reef, Australia (2016-2018)](https://obis.org/dataset/c9d0624e-0bf4-4044-a828-9a25e81cf587) | CC BY-NC 4.0 | 3 |
| *Spizella breweri* | Brewer's Sparrow | [Data from: Migratory, molting, and overwintering strategies of sagebrush-associated songbirds are diverse and flexible](https://doi.org/https://doi.org/10.5441/001/1.749) | CC0 | 8 |
| *Stercorarius longicaudus* | Long-tailed Jaeger | [Data from: Study "Long-tailed Jaeger - GLS - Canadian Arctic"](https://doi.org/10.5441/001/1.558kn337) | CC0 | 8 |
| *Sterna paradisaea* | Arctic Tern | [Tracking arctic tern Sterna paradisaea between breeding sites in the northern arctic and temperate regions and survival/molt areas in the An](https ://doi.org/10.1002/ece3.5459) | CC BY-NC 4.0 | 7 |
| *Sterna paradisaea* | Arctic Tern | [Tracking of Arctic tern migrations 2007-2008](https://doi.org/10.82144/f1e7b55e) | CC BY-NC 4.0 | 1 |
| *Streptopelia turtur* | European Turtle-dove | [TURTUR_VLAANDEREN - European turtle doves (Streptopelia turtur, Columbidae) breeding in Flanders (Belgium)](https://doi.org/10.5281/zenodo.23097871) | CC0 | 4 |
| *Sturnella magna* | Eastern Meadowlark | [Data from: Migratory patterns and connectivity of two North American grassland bird species [eastern meadowlarks]](https://doi.org/10.5441/001/1.04qr5q47) | CC0 | 3 |
| *Syncerus caffer* | African Buffalo | [Data from: Nonparameteric kernel methods for constructing home ranges and utilization distributions](https://doi.org/10.5441/001/1.j900f88t) | CC0 | 1 |
| *Tachymarptis melba* | Alpine Swift | [Data from: Study "Bulgaria Sofia - Long term study on migratory movement of Alpine swifts (Apus melba)"](https://doi.org/10.5441/001/1.7kd62k00) | CC0 | 2 |
| *Tachymarptis melba* | Alpine Swift | [Data from: Study "Switzerland Baden - Long term study on migratory movement of Alpine swifts (Apus melba)"](https://doi.org/10.5441/001/1.d6n476k0) | CC0 | 4 |
| *Tachymarptis melba* | Alpine Swift | [Data from: Study "Turkey Pirasali - Long term study on migratory movement of Alpine swifts (Apus melba)"](https://doi.org/10.5441/001/1.34k562m5) | CC0 | 1 |
| *Tachymarptis melba* | Alpine Swift | [Data from: Study "Switzerland Luzern - Long term study on migratory movement of Alpine swifts (Apus melba)"](https://doi.org/10.5441/001/1.21nq5932) | CC0 | 1 |
| *Thalassarche chrysostoma* | Grey-headed Albatross | [The Retrospective Analysis of Antarctic Tracking (Standardised) Data from the Scientific Committee on Antarctic Research](https://obis.org/dataset/48cb8624-a221-47ed-9a6d-b99b0bb394e0) | CC BY 4.0 | 6 |
| *Thalassarche chrysostoma* | Grey-headed Albatross | [Data from: Classification of animal movement behavior through residence in space and time](https://doi.org/10.5441/001/1.694p666h) | CC0 | 2 |
| *Thalassarche melanophris* | Black-browed Albatross | [The Retrospective Analysis of Antarctic Tracking (Standardised) Data from the Scientific Committee on Antarctic Research](https://obis.org/dataset/48cb8624-a221-47ed-9a6d-b99b0bb394e0) | CC BY 4.0 | 8 |
| *Thalassoica antarctica* | Antarctic Petrel | [Data from: At-sea distribution and prey selection of Antarctic petrels and commercial krill fisheries](https://doi.org/10.5441/001/1.q4gn4q56) | CC0 | 8 |
| *Torgos tracheliotus* | Lappet-faced Vulture | [Data from: Moving beyond curve-fitting: using complementary data to assess alternative explanations for long movements of three vulture spec](https://doi.org/10.5441/001/1.8c56f72s) | CC0 | 1 |
| *Tringa flavipes* | Lesser Yellowlegs | [U.S. Fish and Wildlife Service Argos GPS Satellite Tracking Data for Lesser Yellowlegs (Tringa flavipes)](https://doi.org/10.5066/P9C7JWCC) | CC0 | 8 |
| *Tyrannus savana* | Fork-tailed Flycatcher | [Data from: Breeding latitude predicts timing but not rate of spring migration in a widespread migratory bird in South America](https://doi.org/10.5441/001/1.d95m633h) | CC0 | 8 |
| *Uria aalge* | Common Murre | [Tracking Data for Common Murres (Uria aalge)](https://doi.org/10.5066/P9SOW6V2) | CC0 | 8 |
| *Uria lomvia* | Brunnich's Guillemot | [Data from: Northwest range shifts and shorter wintering period of an Arctic seabird in response to four decades of changing ocean climate](https://doi.org/10.5441/001/1.p1m75qn1) | CC0 | 8 |
| *Ursus americanus* | American Black Bear | [Data from: Study "American black bear movement ecology in Connecticut"](https://doi.org/10.5441/001/1.706) | CC BY 4.0 | 1 |
| *Ursus maritimus* | Polar Bear | [Chukchi Sea Polar Bear Location Data 1985-1996](https://doi.org/10.5066/F7BZ643N) | CC0 | 3 |
| *Ursus maritimus* | Polar Bear | [Locations Collected 1985-2015 from Female Polar Bears (Ursus maritimus) with Dependent Young Instrumented in the Southern Beaufort Sea with ](https://doi.org/10.5066/F7RV0MK4) | CC0 | 5 |
| *Vulpes lagopus* | Arctic Fox | [Data from: Study "Arctic fox Bylot - Argos tracking"](https://doi.org/10.5441/001/1.3gg33bd4) | CC0 | 8 |
| *Vulpes vulpes* | Red Fox | [Data from: Study "Red fox Herschel - Argos tracking"](https://doi.org/10.5441/001/1.51h30m06) | CC0 | 2 |
| *Vulpes vulpes* | Red Fox | [Data from: Study "Red fox Bylot - Argos tracking"](https://doi.org/10.5441/001/1.8qf0ct89) | CC0 | 1 |
| *Xema sabini* | Sabine's Gull | [Data from: Migratory connectivity at high latitudes: Sabine’s gulls (Xema sabini) from a colony in the Canadian High Arctic migrate to diffe](https://doi.org/10.5441/001/1.c745vb70) | CC0 | 8 |

303 datasets feed the 272 species files.

## Datasets read and not used

### Read, had moving animals, but other individuals of the species ranked higher

- 2004_Gudena: Silver eel migration in the Gudena River, Denmark — https://doi.org/10.14284/734
- 2011_Warnow: Silver eel migration in the Warnow catchment — https://doi.org/10.14284/736
- 2014_Nene: Downstream migration of silver eel Anguilla anguilla in the River Nene in 2014 — https://doi.org/10.14284/732
- 2015_PHD_VERHELST_COD - Acoustic telemetry data for Atlantic cod (Gadus morhua) in the Scheldt estuary and southern North Sea (Belgium) — https://doi.org/10.14284/435
- 2015_PHD_VERHELST_EEL - Acoustic telemetry data for European eel (Anguilla anguilla) in the Scheldt estuary and southern North Sea (Belgium) — https://doi.org/10.14284/434
- AICM satellite tracked loggerhead sea turtles from Mozambique 2012 under SWIOFP — https://doi.org/10.82144/3836a080
- Ascension Island green turtles migrations — https://doi.org/10.82144/a0cb5ba6
- Balfry Tags — https://obis.org/dataset/45f2f095-cd87-4b6c-8aea-06cc3a46d421
- Bearded seal (Erignathus barbatus) location data from a satellite telemetry tag (ptt id 38553) deployed in the Arctic Ocean, Beaufort Sea, Bering Sea, — https://obis.org/dataset/57c12087-e8c5-4014-9b54-fca35285691c
- Bearded seal (Erignathus barbatus) location data from a satellite telemetry tag (ptt id 39489) deployed in the Arctic Ocean, Bering Sea, and the Chukc — https://obis.org/dataset/eaccec34-4385-488a-b1a2-d85df2273877
- Bearded seal (Erignathus barbatus) location data from a satellite telemetry tag (ptt id 64459) deployed in the Bering Sea, Chukchi Sea, and the Sea Ok — https://obis.org/dataset/5c8ac4b5-f401-4c04-993a-4fbdbbb0af1c
- Bearded seal (Erignathus barbatus) location data from a satellite telemetry tag (ptt id 64462) deployed in the Bering Sea, and the Chukchi Sea from 20 — https://obis.org/dataset/5c0322d2-09ea-4526-ba0b-2bf4fd287dcb
- Bearded seal (Erignathus barbatus) location data from a satellite telemetry tag (ptt id 66971) deployed in the Bering Sea, and the Chukchi Sea from 20 — https://obis.org/dataset/116738a8-e4ea-4bef-8a9a-8e9f15b58228
- Bearded seal (Erignathus barbatus) location data from a satellite telemetry tag (ptt id 67004) deployed in the Arctic Ocean, Bering Sea, and the Chukc — https://obis.org/dataset/8d6e82b2-c126-4a10-a88b-c99acc2244f0
- Bearded seal (Erignathus barbatus) location data from a satellite telemetry tag (ptt id 67007) deployed in the Arctic Ocean, and the Bering Sea from 2 — https://obis.org/dataset/2f662a76-b242-4875-accd-1530b859416f
- Bearded seal (Erignathus barbatus) location data from a satellite telemetry tag (ptt id 74626) deployed in the Arctic Ocean, Beaufort Sea, Bering Sea, — https://obis.org/dataset/24bb342e-d3ff-4184-ba60-31598ddf7257
- Bearded seal (Erignathus barbatus) location data from a satellite telemetry tag (ptt id 74627) deployed in the Arctic Ocean, Beaufort Sea, Bering Sea, — https://obis.org/dataset/0d0d45a6-19e1-4ab4-8c11-12d811a8b2fd
- Bearded seal (Erignathus barbatus) location data from a satellite telemetry tag (ptt id 74630) deployed in the Bering Sea, and the Chukchi Sea from 20 — https://obis.org/dataset/93cff27e-279e-43ff-8c04-76e149dfdfec
- Bearded seal (Erignathus barbatus) location data from a satellite telemetry tag (ptt id 83904) deployed in the Beaufort Sea, Bering Sea, and the Chukc — https://obis.org/dataset/84538970-dd4f-4adb-9d23-76fb939072c9
- Bearded seal (Erignathus barbatus) location data from a satellite telemetry tag (ptt id 99287) deployed in the Arctic Ocean, Beaufort Sea, Bering Sea, — https://obis.org/dataset/ccdaa15f-cee5-43da-b658-0a2809336ca9
- Bearded seal (Erignathus barbatus) location data from a satellite telemetry tag (ptt id 99310) deployed in the Bering Sea, and the Chukchi Sea from 20 — https://obis.org/dataset/93a76d94-db3e-4180-9c99-c03da372a9ae
- CNMI Sea Turtle Program satellite tracked green turtles 2011 — https://doi.org/10.82144/a921b5a8
- DELTATRACK - Herring gulls (Larus argentatus, Laridae) and lesser black-backed gulls (Larus fuscus, Laridae) breeding at Neeltje Jans (Netherlands) — https://obis.org/dataset/9ca26a96-ff54-45f3-a423-7f6ab9f540ef
- DFO NE Newfoundland Acoustic Array and Atlantic Cod Tagging — https://doi.org/10.14286/pomdkm
- DFO-NL Atlantic Cod Telemetry — https://obis.org/dataset/a369bde0-f95f-46bc-881d-aa619ddcfdb3
- Data from: A novel approach to quantifying the spatiotemporal behavior of instrumented grey seals used to sample the environment — https://doi.org/10.5441/001/1.910p0c20
- Data from: A periodic Markov model to formalise animal migration on a network [white-fronted goose data] — https://doi.org/10.5441/001/1.kk38017f
- Data from: Australia’s east coast humpback whales: satellite tag derived movements on breeding grounds, feeding grounds and along the northern and sou — https://doi.org/10.5441/001/1.294
- Data from: Commuting fruit bats beneficially modulate their flight in relation to wind — https://doi.org/10.5441/001/1.62s17b4v
- Data from: Comparison of movement strategies of three populations of white-bearded wildebeest — https://doi.org/10.5441/001/1.h0t27719
- Data from: Condition-dependent foraging strategies in a coastal seabird: evidence for the rich get richer hypothesis — https://doi.org/10.5441/001/1.212g53s7
- Data from: Deployment details for satellite tags deployed on Antarctic blue whales during the Antarctic blue whale voyage 2013, Ver. 2 — https://doi.org/10.5441/001/1.vr276ns3
- Data from: Effects of multiple targeted repelling measures on the behaviour of individually tracked birds in an area of increasing human-wildlife conf — https://doi.org/10.5441/001/1.vd7jb526
- Data from: Environmental drivers of variability in the movement ecology of turkey vultures (Cathartes aura) in North and South America — https://doi.org/10.5441/001/1.46ft1k05
- Data from: First records of complete annual cycles in water rails Rallus aquaticus show evidence of itinerant breeding and a complex migration system — https://doi.org/10.5441/001/1.761jk64n
- Data from: Flexible flight response to challenging wind conditions in a commuting Antarctic seabird: do you catch the drift? — https://doi.org/10.5441/001/1.q206rm6b
- Data from: Less is more: on-board lossy compression of accelerometer data increases biologging capacity — https://doi.org/10.5441/001/1.8ms7mm80
- Data from: Long-distance seed dispersal by straw-coloured fruit bats varies by season and landscape — https://doi.org/10.5441/001/1.44183438
- Data from: Overall dynamic body acceleration in straw-colored fruit bats increases in headwinds but not with airspeed — https://doi.org/10.5441/001/1.k8n02jn8
- Data from: Pre-laying movements of Yelkouan Shearwaters (Puffinus yelkouan) in the Central Mediterranean [2012-2014] — https://doi.org/10.5441/001/1.66n12c36
- Data from: Science update for the South Peace Northern Caribou (Rangifer tarandus caribou pop. 15) in British Columbia — https://doi.org/10.5441/001/1.p5bn656k
- Data from: Seasonal movements of Gyrfalcons Falco rusticolus include extensive periods at sea [Central-West Greenland] — https://doi.org/10.5441/001/1.v81b20p9
- Data from: Sperm whale dive behavior characteristics derived from intermediate-duration archival tag data — https://doi.org/10.5441/001/1.rj857167
- Data from: State-switching continuous-time correlated random walks — https://doi.org/10.5441/001/1.m7j2263r
- Data from: Study "1000 Cranes. Russia. Altai." — https://doi.org/10.5441/001/1.596
- Data from: Study "1000 Cranes. Russia. Taman. Azov." — https://doi.org/10.5441/001/1.594
- Data from: Study "1000 Cranes. Southern Kazakhstan." — https://doi.org/10.5441/001/1.591
- Data from: Study "1000 Cranes. Ukraine." — https://doi.org/10.5441/001/1.590
- Data from: Study "Bald Eagle - Haliaeetus leucocephalus - Biodiversity Research Institute" [part] — https://doi.org/10.5441/001/1.704
- Data from: Study "Brown Pelican_South Atlantic Bight" [part] — https://doi.org/https://doi.org/10.5441/001/1.730
- Data from: Study "Chelonia mydas_Banc_Arguin_2020_2021" — https://doi.org/10.5441/001/1.636
- Data from: Study "Feral horse (Equus ferus caballus), Wyoming/Colorado, USA" — https://doi.org/10.5441/001/1.4q2t4fn8
- Data from: Study "GPS tracking of American Goshawks--Nevada Department of Wildlife" — https://doi.org/10.5441/001/1.665
- Data from: Study "Herring Gulls (Larus Argentatus); Clark; Massachussets, United States" — https://doi.org/10.5441/001/1.3th8b5q3
- Data from: Study "Herring Gulls (Larus Argentatus); Fifield; Witless Bay, Canada" — https://doi.org/10.5441/001/1.27244v55
- Data from: Study "Herring Gulls (Larus Argentatus); Ronconi; Brier Island, Canada" — https://doi.org/10.5441/001/1.282vr7kd
- Data from: Study "Herring Gulls (Larus Argentatus); Ronconi; Kent Island, Canada" — https://doi.org/10.5441/001/1.t5n4s456
- Data from: Study "Herring Gulls (Larus Argentatus); Ronconi; Sable Island, Canada" — https://doi.org/10.5441/001/1.3264ss3v
- Data from: Study "Leach's storm-petrel GPS - Country Is. - Atlantic Canada - 2017-2022" — https://doi.org/https://doi.org/10.5441/001/1.760
- Data from: Study "Leach's storm-petrel GPS - Kent Is. - Atlantic Canada - 2018-2022" — https://doi.org/https://doi.org/10.5441/001/1.762
- Data from: Study "Leach's storm-petrel GPS - Middle Lawn Is. - Atlantic Canada - 2022-2023" — https://doi.org/https://doi.org/10.5441/001/1.763
- Data from: Study "LifeTrack Bald Eagle" — https://doi.org/10.5441/001/1.642
- Data from: Study "LifeTrack Mongolia Demoiselle cranes" — https://doi.org/10.5441/001/1.599
- Data from: Study "LifeTrack White Stork Sicily" — https://doi.org/10.5441/001/1.4v8q16qf
- Data from: Study "Long-tailed Jaeger - PTT - Canadian Arctic" — https://doi.org/10.5441/001/1.384g5hc7
- Data from: Study "Marbled Murrelets at Desolation Sound, British Columbia, Canada (1998-2001)" — https://doi.org/10.5441/001/1.hr82ph6n
- Data from: Study "Reindeer movement in East Iceland" — https://doi.org/10.5441/001/1.vp4cf4qg
- Data from: Study "Satellite Tracking of Oceanic Loggerhead Turtles in the Mediterranean" — https://doi.org/10.5441/001/1.1f1h87r8
- Data from: Study "Spain Tarragona - Long term study on migratory movement of Alpine swifts (Apus melba)" — https://doi.org/10.5441/001/1.96t76sg0
- Data from: Study "Sperm whales Gulf of Mexico 2011-2013 - Argos data" — https://doi.org/10.5441/001/1.tj291471
- Data from: Study "Sperm whales Gulf of Mexico 2011-2013 - FastLoc GPS data" — https://doi.org/10.5441/001/1.44cb3946
- Data from: Study "Switzerland Biel - Long term study on migratory movement of Alpine swifts (Apus melba)" — https://doi.org/10.5441/001/1.k4g9f2n2
- Data from: Study "Switzerland Lenzburg - Long term study on migratory movement of Alpine swifts (Apus melba)" — https://doi.org/10.5441/001/1.31v444sc
- Data from: Study "Switzerland Solothurn - Long term study on migratory movement of Alpine swifts (Apus melba)" — https://doi.org/10.5441/001/1.nn518dc4
- Data from: Terrestrial and marine foraging strategies of an opportunistic seabird species breeding in the Wadden Sea — https://doi.org/10.5441/001/1.nk286sc0
- Data from: The challenges of the first migration: movement and behavior of juvenile versus adult white storks with insights regarding juvenile mortali — https://doi.org/10.5441/001/1.hn1bd23k
- Data from: The secret life of oilbirds: new insights into the movement ecology of a unique avian frugivore — https://doi.org/10.5441/001/1.35fs26kq
- Data from: Towards a new understanding of migration timing: slower spring than autumn migration in geese reflects different decision rules for stopove — https://doi.org/10.5441/001/1.31c2v92f
- Data from: Tracking post-hibernation behavior and early migration does not reveal the expected sex-differences in a "female-migrating“ bat — https://doi.org/10.5441/001/1.f01815nq
- Data from: Urbanization and artificial light at night reduce the functional connectivity of migratory aerial habitat — https://doi.org/10.5441/001/1.242g6p0r
- Evidence of a Green Turtle Starting its Post-nesting Migration Without Laying All Its Vitellogenic Follicles — https://doi.org/10.82144/2710e21a
- False killer whale (Pseudorca crassidens) location data from a satellite telemetry tag (ptt id 53631) deployed in the North Pacific Ocean, and the Pap — https://obis.org/dataset/0b564df7-7e5f-4266-99fd-33cef9601643
- False killer whale (Pseudorca crassidens) location data from a satellite telemetry tag (ptt id 53644) deployed in the North Pacific Ocean from 2010-09 — https://obis.org/dataset/f9616cde-b8d6-4e15-b082-a74010e1711b
- False killer whale (Pseudorca crassidens) location data from a satellite telemetry tag (ptt id 53652) deployed in the Hawaiian Islands Humpback Whale  — https://obis.org/dataset/f20e0d6b-9603-4d13-88ac-ca2980418b73
- False killer whale (Pseudorca crassidens) location data from a satellite telemetry tag (ptt id 77250) deployed in the Hawaiian Islands Humpback Whale  — https://obis.org/dataset/0a830460-fd71-4d3e-94de-48090aa12409
- False killer whale (Pseudorca crassidens) location data from a satellite telemetry tag (ptt id 77252) deployed in the Hawaiian Islands Humpback Whale  — https://obis.org/dataset/d22afaa3-89e0-4f41-a2b1-d0586f248253
- False killer whale (Pseudorca crassidens) location data from a satellite telemetry tag (ptt id 77252) deployed in the Hawaiian Islands Humpback Whale  — https://obis.org/dataset/ead48002-0ae0-43ae-b8bc-86e355e9b5f9
- False killer whale (Pseudorca crassidens) location data from a satellite telemetry tag (ptt id 77253) deployed in the Hawaiian Islands Humpback Whale  — https://obis.org/dataset/82594aa9-276a-46db-82fc-9e25543b36ec
- False killer whale (Pseudorca crassidens) location data from a satellite telemetry tag (ptt id 85567) deployed in the Hawaiian Islands Humpback Whale  — https://obis.org/dataset/795ba491-c8b0-48c5-b41c-a1e6e7616919
- False killer whale (Pseudorca crassidens) location data from a satellite telemetry tag (ptt id 85586) deployed in the Hawaiian Islands Humpback Whale  — https://obis.org/dataset/6fd7516a-a1ae-4985-805a-72e24eccf05e
- False killer whale (Pseudorca crassidens) location data from a satellite telemetry tag (ptt id 85587) deployed in the Hawaiian Islands Humpback Whale  — https://obis.org/dataset/694108eb-86f5-4aee-97bc-ea0b647d6fe3
- False killer whale (Pseudorca crassidens) location data from a satellite telemetry tag (ptt id 85588) deployed in the Hawaiian Islands Humpback Whale  — https://obis.org/dataset/4ecbdad3-148f-46d9-ae46-701b8a397108
- False killer whale (Pseudorca crassidens) location data from a satellite telemetry tag (ptt id 85589) deployed in the Hawaiian Islands Humpback Whale  — https://obis.org/dataset/03abdc26-3cc1-4c62-afee-81d2ce2892df
- False killer whale (Pseudorca crassidens) location data from a satellite telemetry tag (ptt id 94793) deployed in the Hawaiian Islands Humpback Whale  — https://obis.org/dataset/6835d614-8163-4171-a0b1-c1294d75cc1a
- False killer whale (Pseudorca crassidens) location data from a satellite telemetry tag (ptt id 94804) deployed in the North Pacific Ocean from 2010-10 — https://obis.org/dataset/607aa19f-3fb8-4504-87e4-8dafbcedd132
- False killer whale (Pseudorca crassidens) location data from a satellite telemetry tag (ptt id 94808) deployed in the Hawaiian Islands Humpback Whale  — https://obis.org/dataset/48d21c82-609e-4cb6-9a39-4117d9cfbd5f
- False killer whale (Pseudorca crassidens) location data from a satellite telemetry tag (ptt id 94811) deployed in the Hawaiian Islands Humpback Whale  — https://obis.org/dataset/cf83877d-6fcd-48bd-b7cf-b0f0bfcb06c1
- False killer whale (Pseudorca crassidens) location data from a satellite telemetry tag (ptt id 94812) deployed in the Hawaiian Islands Humpback Whale  — https://obis.org/dataset/a7b649a1-5b5d-4334-aad2-67f5881f50cc
- False killer whale (Pseudorca crassidens) location data from a satellite telemetry tag (ptt id 94813) deployed in the Hawaiian Islands Humpback Whale  — https://obis.org/dataset/11f7fb18-adec-4822-a522-6229da0587c4
- False killer whale (Pseudorca crassidens) location data from a satellite telemetry tag (ptt id 94818) deployed in the Hawaiian Islands Humpback Whale  — https://obis.org/dataset/cfe704b9-54a7-405b-ab7d-c15e90330b8e
- False killer whale (Pseudorca crassidens) location data from a satellite telemetry tag (ptt id 94819) deployed in the Hawaiian Islands Humpback Whale  — https://obis.org/dataset/1bfe4ed9-80be-4a4b-8774-5e4a2a6d8bef
- False killer whale (Pseudorca crassidens) location data from a satellite telemetry tag (ptt id 94820) deployed in the Hawaiian Islands Humpback Whale  — https://obis.org/dataset/bf7b3383-5d6d-47b4-b2d8-1c57d569ab64
- False killer whale (Pseudorca crassidens) location data from a satellite telemetry tag (ptt id 94822) deployed in the Hawaiian Islands Humpback Whale  — https://obis.org/dataset/b7b8e476-d2e3-409f-b063-a1f909200cd9
- False killer whale (Pseudorca crassidens) location data from a satellite telemetry tag (ptt id 98364) deployed in the North Pacific Ocean from 2013-10 — https://obis.org/dataset/560c7bbd-ca6c-4b43-b134-8ca9e5b9e9f7
- False killer whale (Pseudorca crassidens) location data from a satellite telemetry tag (ptt id 98365) deployed in the North Pacific Ocean from 2013-10 — https://obis.org/dataset/f49d61ff-3f38-45f6-ac01-6360f7442a4d
- GPS Tracking Data for Caribou (Rangifer tarandus granti) from the Denali Herd, Alaska, 2010-2018 — https://doi.org/10.5066/P1TSDZVK
- GPS Tracking Data for Caribou (Rangifer tarandus granti) from the Fortymile Herd, Alaska, 1998-1999 — https://doi.org/10.5066/P13E7X8F
- Great white shark (Carcharodon carcharias) location data from a satellite telemetry tag (ptt id 45869) deployed in the North Pacific Ocean from 2009-0 — https://obis.org/dataset/8dead9f3-a621-4024-b118-ed4a6f491200
- Green sea turtle satellite tracking in the Nansha and Penghu Archipelagos 2000-2005 — https://doi.org/10.82144/ab98cefd
- Green sea turtle telemetry in Northwest Costa Rica — https://seamap.env.duke.edu/dataset/2385
- Green turtles (Chelonia mydas) tracking - Muiron and Ningaloo Marine Park, Western Australia, (2018-2019) — https://obis.org/dataset/88f140b4-efbb-43f6-bbd9-631174bc5f8e
- Grey seals ARGOS telemetry in Molene Archipelago — https://doi.org/10.82144/7a1e8da1
- Grey seals GPS telemetry in Baie de Somme — https://doi.org/10.82144/fc45d6e3
- Hinch Tags — https://doi.org/10.14286/rfv7e2
- IFREMER/Kélonia satellite tracked late juvenile loggerhead sea turtles from Réunion Island 2008-2012 — https://doi.org/10.82144/a6d70b9a
- IMOS - Animal Tracking Facility - Acoustic Tracking - Quality Controlled Detections (2007 -2021) — https://obis.org/dataset/0820b10a-5710-4e90-b9ed-a2ad7c7ec742
- IMOS Animal Tracking Facility - Near-realtime satellite tagging in the Timor and Arafura Seas - Campaign: tu126 — https://obis.org/dataset/77030450-e6f5-43f0-b3fa-d0414d675eee
- Jupiter Inlet Green Turtle Telemetry Study — https://obis.org/dataset/66679686-8047-4c81-a3b6-ea5799fd6a0b
- LBBG_JUVENILE - Juvenile lesser black-backed gulls (Larus fuscus, Laridae) and herring gulls (Larus argentatus, Laridae) hatched in Zeebrugge (Belgium — https://doi.org/10.5281/zenodo.22083230
- LTER Antarctic satellite telemetry of humpback whales — https://doi.org/10.82144/a67782d6
- Location of  stopping sites from satellite tracking of 25 bar-tailed godwits (Limosa lapponica)  in the East Asian–Australasian Flyway (EAAF). (2015-2 — https://obis.org/dataset/562af5fe-eb3e-451a-8c1b-fc8165f76da2
- Loggerhead satellite tracking data from Rethymno, Crete, Greece — https://doi.org/10.82144/74defb4c
- Loggerhead turtle movement off the coast of Taiwan — https://doi.org/10.82144/6b228135
- MH_WATERLAND - Western marsh harriers (Circus aeruginosus, Accipitridae) breeding near the Belgium-Netherlands border — https://doi.org/10.5281/zenodo.10053583
- Ningaloo Outlook turtle tracking of Green turtles (Chelonia mydas), Western Australia (2018-present) — https://obis.org/dataset/79836eba-9a98-45d5-b389-702f4b3f8f76
- Noakes Tags — https://obis.org/dataset/de1b9e9a-d29a-4052-8706-29849dc7a8f3
- Olive ridley sea turtle tracking near Ghana 2009 — https://doi.org/10.82144/16799311
- Population abundance, trend, structure and distribution of the endangered Antarctic blue whale - Satellite Tag — https://obis.org/dataset/d2fac851-9710-4c5c-99bb-5e59c875214d
- Ribbon seal (Histriophoca fasciata) location data from a satellite telemetry tag (ptt id 131373) deployed in the Bering Sea from 2014-04-28 to 2014-12 — https://obis.org/dataset/0ae336b5-d9a4-42cd-af95-dab7cd92d4b8
- Ribbon seal (Histriophoca fasciata) location data from a satellite telemetry tag (ptt id 39490) deployed in the Bering Sea from 2014-04-26 to 2014-05- — https://obis.org/dataset/5a9d4c95-c1c2-4690-b264-248a92958301
- Ribbon seal (Histriophoca fasciata) location data from a satellite telemetry tag (ptt id 39496) deployed in the Bering Sea from 2010-05-23 to 2010-12- — https://obis.org/dataset/23432dd9-ce95-4916-bd5b-f74f0cb0c091
- Ribbon seal (Histriophoca fasciata) location data from a satellite telemetry tag (ptt id 40857) deployed in the Bering Sea from 2010-05-23 to 2011-04- — https://obis.org/dataset/9696dbd1-8ae7-4b01-b071-e14bb081783a
- Ribbon seal (Histriophoca fasciata) location data from a satellite telemetry tag (ptt id 40862) deployed in the Bering Sea from 2014-04-20 to 2014-04- — https://obis.org/dataset/dc17c738-2b74-4ccb-8845-6e8a92a2cb53
- Ribbon seal (Histriophoca fasciata) location data from a satellite telemetry tag (ptt id 58005) deployed in the Bering Sea, and the North Pacific Ocea — https://obis.org/dataset/0f8aed83-085e-40de-b929-65baed49d300
- Ribbon seal (Histriophoca fasciata) location data from a satellite telemetry tag (ptt id 58012) deployed in the Bering Sea, and the North Pacific Ocea — https://obis.org/dataset/55a52768-198c-40ba-9832-2991fbaa7db9
- Ribbon seal (Histriophoca fasciata) location data from a satellite telemetry tag (ptt id 64479) deployed in the Bering Sea, Gulf of Alaska, and the No — https://obis.org/dataset/2dd8c33a-7342-4c22-8302-60a5b029775c
- Ribbon seal (Histriophoca fasciata) location data from a satellite telemetry tag (ptt id 64481) deployed in the Bering Sea, and the North Pacific Ocea — https://obis.org/dataset/ecdad8c8-251b-4f72-b2ae-fe464380e46e
- Ribbon seal (Histriophoca fasciata) location data from a satellite telemetry tag (ptt id 64482) deployed in the Bering Sea from 2009-06-03 to 2010-05- — https://obis.org/dataset/2fbbe8dd-c196-4962-8f41-a41ed58e95a3
- Ribbon seal (Histriophoca fasciata) location data from a satellite telemetry tag (ptt id 64484) deployed in the Bering Sea from 2009-05-30 to 2010-03- — https://obis.org/dataset/b5c6f684-562f-4ab0-aba2-8956aa77d38f
- Ribbon seal (Histriophoca fasciata) location data from a satellite telemetry tag (ptt id 64486) deployed in the Bering Sea from 2009-06-01 to 2010-04- — https://obis.org/dataset/f24f17eb-1e2b-4269-bce8-965b5f93b867
- Ribbon seal (Histriophoca fasciata) location data from a satellite telemetry tag (ptt id 64489) deployed in the Bering Sea from 2009-05-29 to 2010-05- — https://obis.org/dataset/871c3eef-3b1c-4dba-998c-a183adb9a4a7
- Ribbon seal (Histriophoca fasciata) location data from a satellite telemetry tag (ptt id 64490) deployed in the Bering Sea from 2009-05-31 to 2010-01- — https://obis.org/dataset/a57883d0-7366-4485-bafc-5684608d7ffc
- Ribbon seal (Histriophoca fasciata) location data from a satellite telemetry tag (ptt id 64492) deployed in the Bering Sea from 2009-06-02 to 2010-01- — https://obis.org/dataset/983b02b5-befe-46e3-831c-75dc0dbe8d78
- Ribbon seal (Histriophoca fasciata) location data from a satellite telemetry tag (ptt id 65927) deployed in the Bering Sea from 2007-05-22 to 2008-01- — https://obis.org/dataset/25d91782-a403-4b77-bdbe-3f8fffced1c2
- Ribbon seal (Histriophoca fasciata) location data from a satellite telemetry tag (ptt id 65928) deployed in the Bering Sea from 2007-05-17 to 2008-04- — https://obis.org/dataset/93d13ad7-d65f-45df-ae2c-30664f3b9d82
- Ribbon seal (Histriophoca fasciata) location data from a satellite telemetry tag (ptt id 66949) deployed in the Bering Sea from 2014-04-15 to 2014-05- — https://obis.org/dataset/b64b140a-5fc4-4590-9d77-fb7bd281cd03
- Ribbon seal (Histriophoca fasciata) location data from a satellite telemetry tag (ptt id 74629) deployed in the Bering Sea from 2007-05-29 to 2008-04- — https://obis.org/dataset/cafef7e1-c1d8-49f7-9fd3-0526a9566469
- Ribbon seal (Histriophoca fasciata) location data from a satellite telemetry tag (ptt id 74643) deployed in the Bering Sea from 2007-05-25 to 2008-05- — https://obis.org/dataset/ffd459e2-5fc6-434a-a13d-b91fd3aa70c0
- Ribbon seal (Histriophoca fasciata) location data from a satellite telemetry tag (ptt id 85853) deployed in the Arctic Ocean, Bering Sea, and the Chuk — https://obis.org/dataset/a703a7a4-323f-4b08-b954-c6ed3791e214
- Ribbon seal (Histriophoca fasciata) location data from a satellite telemetry tag (ptt id 85861) deployed in the Bering Sea from 2009-06-02 to 2009-09- — https://obis.org/dataset/46a4b512-2ebf-468b-893a-f413dcad0ffb
- Ribbon seal (Histriophoca fasciata) location data from a satellite telemetry tag (ptt id 85863) deployed in the Bering Sea from 2009-06-02 to 2010-01- — https://obis.org/dataset/faff22e7-defc-4f67-a164-1fe951cf3fa0
- Ribbon seal (Histriophoca fasciata) location data from a satellite telemetry tag (ptt id 85870) deployed in the Bering Sea from 2009-06-09 to 2009-12- — https://obis.org/dataset/64a3ca14-7755-47d8-8356-bfa273bfd22f
- Ribbon seal (Histriophoca fasciata) location data from a satellite telemetry tag (ptt id 85872) deployed in the Bering Sea from 2009-06-07 to 2009-12- — https://obis.org/dataset/ea0e8e56-c1e7-43fb-9d3f-67d0da5322d1
- Ribbon seal (Histriophoca fasciata) location data from a satellite telemetry tag (ptt id 85876) deployed in the Bering Sea, and the Chukchi Sea from 2 — https://obis.org/dataset/f1466f30-558e-458c-940e-6e9fa4d7b830
- Ribbon seal (Histriophoca fasciata) location data from a satellite telemetry tag (ptt id 85881) deployed in the Bering Sea from 2009-06-04 to 2010-03- — https://obis.org/dataset/7db3e354-da94-420c-9e9a-91e2331d5a61
- Ribbon seal (Histriophoca fasciata) location data from a satellite telemetry tag (ptt id 99277) deployed in the Bering Sea from 2014-04-12 to 2014-05- — https://obis.org/dataset/58548799-75c2-42b6-a188-29da6eee6a68
- Ribbon seal (Histriophoca fasciata) location data from a satellite telemetry tag (ptt id 99283) deployed in the Bering Sea, and the Chukchi Sea from 2 — https://obis.org/dataset/8165bc4b-5e20-4a9f-a134-385d57c3de2f
- SMRU Elephant Seal Pup Tracking 1995-1996 — https://doi.org/10.82144/665ee66e
- SPG - Atlantic salmon migration, survival and disease — https://obis.org/dataset/8a5040ba-4284-4146-a727-30375d243846
- SWFSC juvenile loggerhead sea turtle tracking 2002-2005 — https://doi.org/10.82144/4774e438
- Satellite telemetry of green turtles from Spanish waters — https://seamap.env.duke.edu/dataset/2414
- Satellite tracked green turtles in the South China Sea 1993-1994 — https://doi.org/10.82144/21941d09
- Sea Sense satellite tracked green sea turtles from Tanzania 2012 under SWIOFP — https://doi.org/10.82144/4bf1eed2
- Shippagan, NB: Cod tagging — https://doi.org/10.14286/gjhu99
- Spotted seal (Phoca largha) location data from a satellite telemetry tag (ptt id 174785) deployed in the Bering Sea, and the Chukchi Sea from 2018-04- — https://obis.org/dataset/1b4e802b-f7cb-4d0f-a0e1-f5a5868420b2
- Spotted seal (Phoca largha) location data from a satellite telemetry tag (ptt id 174787) deployed in the Bering Sea from 2018-04-10 to 2018-06-10, dep — https://obis.org/dataset/2666f40f-e522-4a93-9644-a23be4978e32
- Spotted seal (Phoca largha) location data from a satellite telemetry tag (ptt id 174790) deployed in the Bering Sea from 2018-04-18 to 2018-05-27, dep — https://obis.org/dataset/fc530264-c33e-4929-a1df-64c2d55fa2aa
- Spotted seal (Phoca largha) location data from a satellite telemetry tag (ptt id 174805) deployed in the Bering Sea from 2018-04-20 to 2018-05-23, dep — https://obis.org/dataset/17612f43-b3d5-4f65-9cbb-b21970a98e2b
- Spotted seal (Phoca largha) location data from a satellite telemetry tag (ptt id 37515) deployed in the Bering Sea, and the Chukchi Sea from 2010-05-2 — https://obis.org/dataset/1adfa4d2-f2b1-414a-abba-f1b9205461b1
- Spotted seal (Phoca largha) location data from a satellite telemetry tag (ptt id 37909) deployed in the Bering Sea, and the Chukchi Sea from 2014-04-2 — https://obis.org/dataset/5d99cff3-c20d-4b3e-89db-4cad63068c70
- Spotted seal (Phoca largha) location data from a satellite telemetry tag (ptt id 38549) deployed in the Bering Sea from 2014-04-29 to 2014-06-13, depl — https://obis.org/dataset/bb65d96f-c562-4477-a0ff-eae7ba0d4008
- Spotted seal (Phoca largha) location data from a satellite telemetry tag (ptt id 39482) deployed in the Bering Sea, and the Chukchi Sea from 2014-04-2 — https://obis.org/dataset/a26d68e1-be44-47fb-b974-9e2e34991bfe
- Spotted seal (Phoca largha) location data from a satellite telemetry tag (ptt id 57999) deployed in the Bering Sea, and the Chukchi Sea from 2005-09-2 — https://obis.org/dataset/b9cd5be3-aab3-47cc-88e1-96e40e78289b
- Spotted seal (Phoca largha) location data from a satellite telemetry tag (ptt id 58001) deployed in the Bering Sea, and the Chukchi Sea from 2005-09-2 — https://obis.org/dataset/827e9924-2dcb-4285-a289-083414f3f072
- Spotted seal (Phoca largha) location data from a satellite telemetry tag (ptt id 58014) deployed in the Bering Sea, and the Chukchi Sea from 2005-09-2 — https://obis.org/dataset/cf298ef3-5ecd-478d-99bf-1f014e3c88cb
- Spotted seal (Phoca largha) location data from a satellite telemetry tag (ptt id 64485) deployed in the Bering Sea from 2009-06-03 to 2009-10-23, depl — https://obis.org/dataset/e5fff11c-616f-43be-97ca-7f87d02a6474
- Spotted seal (Phoca largha) location data from a satellite telemetry tag (ptt id 64488) deployed in the Bering Sea, and the Chukchi Sea from 2009-06-0 — https://obis.org/dataset/7e276c58-d803-4b46-926b-22c2bd504eb7
- Spotted seal (Phoca largha) location data from a satellite telemetry tag (ptt id 65932) deployed in the Bering Sea from 2006-05-06 to 2006-06-20, depl — https://obis.org/dataset/e2dc5088-3565-4ae6-90a9-97413a0ec76c
- Spotted seal (Phoca largha) location data from a satellite telemetry tag (ptt id 66973) deployed in the Bering Sea, and the Chukchi Sea from 2014-04-2 — https://obis.org/dataset/39807a34-1805-44ea-9b85-353aa7d34aec
- Spotted seal (Phoca largha) location data from a satellite telemetry tag (ptt id 66978) deployed in the Bering Sea, and the Chukchi Sea from 2014-04-2 — https://obis.org/dataset/ef950aa3-50ce-42ed-b00c-c4ef4e6fdf3c
- Spotted seal (Phoca largha) location data from a satellite telemetry tag (ptt id 74631) deployed in the Bering Sea from 2009-06-06 to 2010-05-04, depl — https://obis.org/dataset/f163d842-a5ef-4f26-84d2-8112b4173f88
- Spotted seal (Phoca largha) location data from a satellite telemetry tag (ptt id 74635) deployed in the Bering Sea from 2009-05-23 to 2009-10-28, depl — https://obis.org/dataset/6c9cc5fb-3e8a-4829-970e-fed9a0c69d13
- Spotted seal (Phoca largha) location data from a satellite telemetry tag (ptt id 74637) deployed in the Bering Sea, and the Chukchi Sea from 2010-05-0 — https://obis.org/dataset/f7a29bbf-4ec4-4e64-88c8-d574936a3edd
- Spotted seal (Phoca largha) location data from a satellite telemetry tag (ptt id 74644) deployed in the Bering Sea from 2007-05-07 to 2008-03-03, depl — https://obis.org/dataset/37a68bf2-6952-44e1-ad3b-8dc6a174d7f7
- Spotted seal (Phoca largha) location data from a satellite telemetry tag (ptt id 85855) deployed in the Bering Sea from 2010-05-08 to 2010-10-31, depl — https://obis.org/dataset/ef2141c2-0241-42a5-835a-2e184b562ec4
- Spotted seal (Phoca largha) location data from a satellite telemetry tag (ptt id 85857) deployed in the Bering Sea, Chukchi Sea, and the East Siberian — https://obis.org/dataset/15b59dfd-8b55-4224-ab83-bfc856e4b0fb
- Spotted seal (Phoca largha) location data from a satellite telemetry tag (ptt id 85858) deployed in the Arctic Ocean, Beaufort Sea, Bering Sea, and th — https://obis.org/dataset/5bf4b043-7342-4fee-8f1e-195cb9c87105
- Spotted seal (Phoca largha) location data from a satellite telemetry tag (ptt id 85859) deployed in the Bering Sea, Gulf of Alaska, and the Northweste — https://obis.org/dataset/60ddbf40-34b9-4781-9558-2c80749adf1f
- Spotted seal (Phoca largha) location data from a satellite telemetry tag (ptt id 85864) deployed in the Bering Sea, and the Chukchi Sea from 2009-05-1 — https://obis.org/dataset/c2ae22a1-2e9f-40db-aa90-c92b8667a548
- Spotted seal (Phoca largha) location data from a satellite telemetry tag (ptt id 85869) deployed in the Bering Sea from 2010-05-06 to 2011-01-08, depl — https://obis.org/dataset/8e3e62f4-6a30-406e-aa0a-6eef5f4d268d
- Spotted seal (Phoca largha) location data from a satellite telemetry tag (ptt id 85871) deployed in the Bering Sea from 2009-05-23 to 2010-02-28, depl — https://obis.org/dataset/a9b4efc9-fc61-4b9c-a187-858b6db25670
- Spotted seal (Phoca largha) location data from a satellite telemetry tag (ptt id 85877) deployed in the Bering Sea from 2010-05-06 to 2010-06-26, depl — https://obis.org/dataset/fb140e4b-a240-4846-9303-e042886dd53e
- Spotted seal (Phoca largha) location data from a satellite telemetry tag (ptt id 85878) deployed in the Arctic Ocean, Beaufort Sea, Bering Sea, and th — https://obis.org/dataset/14e60b01-6a89-4d29-8ab0-520f6193af82
- Svalbard Tracking Project — https://doi.org/10.14286/yomjsh
- TOPP Albatrosses 2002-06 — https://seamap.env.duke.edu/dataset/477
- The Confederacy of Mainland Mi'kmaq acoustic telemetry — https://obis.org/dataset/dfa917d4-1dd7-4a51-8f83-ccb4efb2dd76
- Tracking Data for Thick-billed Murres (Uria lomvia) — https://doi.org/10.5066/P983BSVQ
- Tracking Olive Ridley turtles off Cape York Peninsula using satellite tags (2010) — https://obis.org/dataset/39482a9d-8fff-460b-94b9-00214f57223c
- Tracking of hawksbill and green turtles on the North-west Shelf, Western Australia (2017-2018) — https://obis.org/dataset/b1253eed-05ce-41bc-9cb9-0fe001ec37b5
- Tracking of the broadbill swordfish Xiphias gladius in the South Pacific Ocean (2004-2013) — https://obis.org/dataset/96041282-9386-4a8a-a564-fd753f1222b0
- Tracking two rehabilitated green turtles off Eastern Australia using satellite tags (2010 - 2011) — https://obis.org/dataset/6d5df2d0-f41d-4d92-87c4-8642d5a39cfa
- University of Eldoret satellite tracked green sea turtles from Kenya 2012 under SWIOFP — https://doi.org/10.82144/0d5733a7
- Using acoustic telemetry to study Endangered Atlantic Whitefish (Coregonus huntsmani) ecology in native and novel habitats. — https://obis.org/dataset/ff433840-150b-4c02-bf07-86c9dacd8dba

### Read, nothing usable

No individual moved more than 50 km, the files hold no location columns (raw light levels, accelerometers), or no geolocator track passed the tests above.

- Data from: Fat, weather, and date affect migratory songbirds’ departure decisions, routes, and time it takes to cross the Gulf of  (Catharus ustulatus, Hylocichla mustelina, Vireo olivaceus) — https://doi.org/10.5441/001/1.12hv60k6
- Data from: How far do Asian forest hornbills disperse seeds? (Buceros bicornis, Rhyticeros undulatus) — https://doi.org/10.5441/001/1.14sm8k1d
- Data from: Foraging and roosting behaviour of the fringe-lipped bat, Trachops cirrhosus, on Barro Colorado Island, Panamá (Trachops cirrhosus) — https://doi.org/10.5441/001/1.15pq1m81
- Data from: Migration strategies of the Baltic Dunlin: rapid jump migration in the autumn but slower skipping type spring migration — https://doi.org/10.5441/001/1.1rr405mg
- Data from: Cozy in the city: the morphology and spatial ecology of copperheads in an urban forest (Agkistrodon contortrix) — https://doi.org/10.5441/001/1.1rs3j824
- Data from: Constructing and evaluating a continent-wide migratory songbird network across the annual cycle — https://doi.org/10.5441/001/1.25551gr6
- Data from: Great flexibility in autumn movement patterns of European Gadwalls (Anas strepera) — https://doi.org/10.5441/001/1.26dg08hv
- Data from: Foraging and mating behaviors of Hypsignathus monstrosus at the bat-human interface in central African rainforest (Hypsignathus monstrosus) — https://doi.org/10.5441/001/1.278
- Data from: Greater spear nosed bats commute long distances alone, rest together, but forage apart (Phyllostomus hastatus) — https://doi.org/10.5441/001/1.282
- Data from: Spatiotemporally variable snow properties drive habitat use of an Arctic mesopredator (Gulo gulo) — https://doi.org/10.5441/001/1.290
- Data from: Coexistence of two sympatric predators in a transitional ecosystem under constraining environmental conditions: a persp (Vulpes lagopus, Vulpes vulpes) — https://doi.org/10.5441/001/1.291
- Data from: Influence of visual perception on movement decisions by an ungulate prey species (Odocoileus virginianus) — https://doi.org/10.5441/001/1.293
- Data from: Home range size of domestic cats in Spain — https://doi.org/10.5441/001/1.296
- Data from: Seasonal shifts in tropical insect ephemerality drive bat foraging effort (Noctilio albiventris) — https://doi.org/10.5441/001/1.297
- Data from: Animal behavior, cost-based corridor models, and real corridors — https://doi.org/10.5441/001/1.2tp2j43g
- Data from: Study "Red Fox (Vulpes vulpes) in UK wet grasslands" (Vulpes vulpes) — https://doi.org/10.5441/001/1.304
- Data from: Winter GPS tagging reveals home ranges during the breeding season for a boreal-nesting migrant songbird, the Golden-cro (Zonotrichia atricapilla) — https://doi.org/10.5441/001/1.307
- Data from: Consistent long-distance foraging flights across years and seasons at colony level in a neotropical bat [2023] (Phyllostomus hastatus) — https://doi.org/10.5441/001/1.322
- Data from: Study "Movement patterns of seed dispersing spotted nutcrackers (Nucifraga caryocatactes)" (Nucifraga caryocatactes) — https://doi.org/10.5441/001/1.324
- Data from: ﻿﻿GPS tracking technology and re-visiting the relationship between the avian visual wulst and homing pigeon navigation — https://doi.org/10.5441/001/1.326
- Data from: Study "Bar-tailed Godwit geolocator tracking New Zealand 2013-2014" (Limosa lapponica) — https://doi.org/10.5441/001/1.327
- Data from: Study "Red Knot geolocator tracking New Zealand 2013" (Calidris canutus) — https://doi.org/10.5441/001/1.328
- Data from: Temporal and contextual consistency of leadership in homing pigeon flocks — https://doi.org/10.5441/001/1.33159h1h
- Data from: Landscape heterogeneity and novelty drive avian oscillatory flight behaviour during forebrain wulst-dependent visual ma — https://doi.org/10.5441/001/1.337
- Data from: Back to the wild: Post-translocation GPS monitoring of a rehabilitated ocelot (Leopardus pardalis) in a high competitio (Leopardus pardalis) — https://doi.org/10.5441/001/1.348
- Data from: Study "Cassin's Auklet at Triangle Island, northeast Pacific (1999-2001)" (Ptychoramphus aleuticus) — https://doi.org/10.5441/001/1.349
- Gyrfalcon, High Arctic Institute, northwest Greenland-reference-data — https://doi.org/10.5441/001/1.3833b9n1/2
- Data from: Jaguar movement database—a GPS-based movement dataset of an apex predator in the Neotropics (Panthera onca) — https://doi.org/10.5441/001/1.3c4fv0m4
- Data from: Correcting for missing and irregular data in home-range estimation — https://doi.org/10.5441/001/1.3gj67c2k
- Data from: Modelling landscape connectivity for greater horseshoe bat using an empirical quantification of resistance (Rhinolophus ferrumequinum) — https://doi.org/10.5441/001/1.3pk82706
- Data from: Spatial ecology of copperhead snakes (Agkistrodon contortrix) in response to urban park trails (Agkistrodon contortrix) — https://doi.org/10.5441/001/1.3v106n1n
- Data from: Stink or swim: techniques to meet the challenges for the study and conservation of small critters that hide, swim or cl (Nasua narica, Potos flavus) — https://doi.org/10.5441/001/1.41076dq1
- Data from: The homing pigeons’ olfactory map is affected by geographical barriers — https://doi.org/10.5441/001/1.477cd5fs
- Data from: Vultures respond to challenges of near-ground thermal soaring by varying bank angle (Gyps fulvus, Gyps himalayensis) — https://doi.org/10.5441/001/1.4f03k6s5
- Data from: Spatial ecology of the water opossum Chironectes minimus in Atlantic Forest streams (Chironectes minimus) — https://doi.org/10.5441/001/1.4rr97k10
- Data from: European free-tailed bats use topography and nocturnal updrafts to fly high and fast (Tadarida teniotis) — https://doi.org/10.5441/001/1.52nn82r9
- Data from: Eastern coyote home range, habitat selection and survival in the Albany pine bush landscape (Canis latrans, Procyon lotor, Urocyon cinereoargenteus, Vulpes vulpes) — https://doi.org/10.5441/001/1.56pf8220
- Data from: Spring foraging movements of an urban population of grey-headed flying foxes (Pteropus poliocephalus) (Pteropus poliocephalus) — https://doi.org/10.5441/001/1.5bd6pq55
- Data from: Forecasting spring from afar? Timing of migration and predictability of phenology along different migration routes of a — https://doi.org/10.5441/001/1.5d3f0664
- Data from: First three-dimensional tracks of bat migration reveal large amounts of individual behavioral flexibility (Nyctalus noctula) — https://doi.org/10.5441/001/1.5d736bf0
- Data from: Individual variation in migratory path and behavior among Eastern Lark Sparrows — https://doi.org/10.5441/001/1.5jd56s8h
- Data from: Forecasting spring from afar? Timing of migration and predictability of phenology along different migration routes of a — https://doi.org/10.5441/001/1.5k6b1364
- Data from: Satellite telemetry of Blue-throated Macaws in Barba Azul Nature Reserve (Beni, Bolivia) reveals likely breeding areas (Ara glaucogularis) — https://doi.org/10.5441/001/1.5nd951n8
- Data from: The owl gull: exclusively nocturnal foraging by the Swallow-tailed Gull Creagrus furcatus in Galápagos (Creagrus furcatus) — https://doi.org/10.5441/001/1.605
- Data from: Simulating the transmission of foot-and-mouth disease among mobile herds in the Far North Region, Cameroon — https://doi.org/10.5441/001/1.61896g63
- Data from: Study "Leopards, vervets, and baboons in Laikipia, Kenya" [baboons] (Papio anubis) — https://doi.org/10.5441/001/1.625
- Data from: Staying close to home: horizontal movements of satellite-tracked reef manta rays Mobula alfredi (Krefft, 1868) in the w — https://doi.org/10.5441/001/1.626
- Data from: Study "Using conservation technologies to understand the life of Andean Bears in and near Manu National Park" [part] (Tremarctos ornatus) — https://doi.org/10.5441/001/1.628
- Data from: Delayed response and biosonar perception explain movement coordination in trawling bats (Myotis daubentoni) — https://doi.org/10.5441/001/1.62h1f7k9
- Data from: Study "Fishing cat (Prionairulus viverrinus) study in Khao Sam Roi Yot, Thailand" (Prionailurus viverrinus) — https://doi.org/10.5441/001/1.644
- Data from: Study "GPS tracking of Peruvian boobies" (Sula variegata) — https://doi.org/10.5441/001/1.645
- Data from: Study "GPS tracking of guanay cormorants" (Leucocarbo bougainvillii) — https://doi.org/10.5441/001/1.646
- Data from: Foraging habitat choice of white-tailed tropicbirds revealed by fine-scale GPS tracking and remote sensing (Phaethon lepturus) — https://doi.org/10.5441/001/1.649s6f21
- Data from: Study "Carnivore movements near Black Rock Forest New York" [part] (Lynx rufus, Pekania pennanti) — https://doi.org/10.5441/001/1.652
- Data from: Study "GPS tracking of Texas Tortoises in South Texas USA (Guerra et al. 2025)" (Gopherus berlandieri) — https://doi.org/10.5441/001/1.655
- Data from: Study "Bobcat spatial ecology study in the Olympic Peninsula, Washington" (Lynx rufus) — https://doi.org/10.5441/001/1.658
- Data from: Ice cover and partner removal increase movements of invasive mesopredator in the coastal island mosaic (Nyctereutes procyonoides) — https://doi.org/10.5441/001/1.659
- Data from: Invasive wild pig movement and space use in a mixed-use forest landscape, South Carolina (Sus scrofa) — https://doi.org/10.5441/001/1.667
- Data from: Tracking the migration of a nocturnal aerial insectivore in the Americas — https://doi.org/10.5441/001/1.66jq0844
- Data from: Study "Wild Pig/Boar GPS Study on Rangeland-Sus scrofa-Oklahoma" [part] (Sus scrofa) — https://doi.org/10.5441/001/1.672
- Data from: Home range reduction of Tapirus terrestris raised by the Sarayaku community, Pastaza, Ecuador (Tapirus terrestris) — https://doi.org/10.5441/001/1.677
- Data from: Study "Foraging movement patterns of lactating Mexican long-nosed bats in central Mexico" (Leptonycteris nivalis) — https://doi.org/10.5441/001/1.696
- Data from: Abundance, diet and foraging of Galápagos Barn Owls (Tyto furcata punctatissima) (Tyto furcata) — https://doi.org/10.5441/001/1.699
- Data from: Feeling the heat: elevated temperature affects male display activity of a lekking grassland bird — https://doi.org/10.5441/001/1.6df055p6
- Data from: Space use and interactions of two introduced mesopredators, European red fox and feral cat, in an arid landscape — https://doi.org/10.5441/001/1.6m6h9s33
- Data from: Circadian rhythms enable efficient resource selection in a human-modified landscape (Wallabia bicolor) — https://doi.org/10.5441/001/1.6ss053tn
- Data from: Post-fledging habitat selection of a Purple Heron Ardea purpurea revealed by GPS/GSM telemetry (Ardea purpurea) — https://doi.org/10.5441/001/1.6tn1208h
- Data from: Remote estimation of overwintering home ranges in an elusive migratory nocturnal bird (Antrostomus vociferus) — https://doi.org/10.5441/001/1.6v110sv8
- Data from: Study "Snowy Range Moose in Wyoming (2019-2020)" (Alces alces) — https://doi.org/10.5441/001/1.700
- Data from: Study "Jackson Moose" [part] (Alces alces) — https://doi.org/10.5441/001/1.701
- Data from: Study "Geolocations of migratory common stonechat complex in Central Asia Flyway" (Saxicola maurus) — https://doi.org/10.5441/001/1.705
- Data from: Study "UCSB Urban Raccoon Project" [part] (Procyon lotor) — https://doi.org/10.5441/001/1.709
- Data from: Study "Spatial ecology of plains spotted skunks in a Texas coastal prairie rangeland (Perkins 2019-2021)" [part] (Spilogale interrupta) — https://doi.org/10.5441/001/1.713
- Data from: Study "Wyoming Bighorn Mountain Moose" [part] (Alces alces) — https://doi.org/10.5441/001/1.714
- Data from: Study "GPS tracking of wild pigs in southern Florida (2019-2021)" (Sus scrofa) — https://doi.org/10.5441/001/1.719
- Data from: Pigeon navigation: exposure to environmental odours prior to release is sufficient for homeward orientation, but not fo — https://doi.org/10.5441/001/1.721tr877
- Data from: Spatio-temporal overlap between purse seine fisheries and Humboldt penguin feeding areas in northern Chile (Spheniscus humboldti) — https://doi.org/10.5441/001/1.725
- Data from: Toward reliable population density estimates of partially marked populations using spatially explicit mark-resight meth (Vulpes vulpes) — https://doi.org/10.5441/001/1.72hh609t
- Data from: Of shared homes and pathways: free-ranging dog movement and habitat use in a human-wildlife landscape in India (Canis lupus) — https://doi.org/10.5441/001/1.738
- Data from: So close yet so far: movement patterns of livestock guarding dogs in a shared landscape in Romania (Canis lupus) — https://doi.org/10.5441/001/1.739
- Data from: Translocate or manage onsite? Similar welfare outcomes for koalas during plantation harvest (Phascolarctos cinereus) — https://doi.org/10.5441/001/1.740
- Data from: Homing pigeon navigation relies on superparamagnetic macrophages under overcast conditions — https://doi.org/10.5441/001/1.744_2
- Data from: Uncovering behavioural states from animal activity and site fidelity patterns (Canis latrans, Puma concolor) — https://doi.org/10.5441/001/1.7d8301h2
- Data from: Two subspecies of a songbird migrant optimise departure from a coastal stopover with regard to weather and the route ly (Oenanthe oenanthe) — https://doi.org/10.5441/001/1.7nv75953
- Data from: Common noctules exploit low levels of the aerosphere — https://doi.org/10.5441/001/1.7t4b97qf
- Data from: Scaring waterfowl as a management tool: how much more do geese forage after disturbance? (Anser albifrons) — https://doi.org/10.5441/001/1.7tp81b7b
- Thick-billed murre Patterson Coats meps13890_part-reference-data — https://doi.org/10.5441/001/1.81bs0nf7/5
- Data from: Automated telemetry reveals age specific differences in flight duration and speed are driven by wind conditions in a mi (Passerculus sandwichensis) — https://doi.org/10.5441/001/1.82652t83
- Data from: Habitat selection by a predator of rodent pests is resilient to wildfire in a vineyard agroecosystem (Tyto furcata) — https://doi.org/10.5441/001/1.82b5h1rk
- Data from: Home range use and movement patterns of non-native feral goats in a tropical island montane dry landscape — https://doi.org/10.5441/001/1.86v62sd5
- Data from: A pan-European, multi-population assessment of migratory connectivity in a near-threatened migrant bird — https://doi.org/10.5441/001/1.874gb577
- Data from: Prey capture and selection throughout the breeding season in a deep-diving generalist seabird, the thick-billed murre (Uria lomvia) — https://doi.org/10.5441/001/1.8b3k178b
- Data from: Study "Barn Swallow Hirundidae GPS data from Boulder County, CO, USA" (Hirundo rustica) — https://doi.org/10.5441/001/1.8c9b82qk
- Data from: Stink or swim: techniques to meet the challenges for the study and conservation of small critters that hide, swim or cl (Nasua narica, Potos flavus) — https://doi.org/10.5441/001/1.8d8385j0
- Data from: Flexibility of continental navigation and migration in European mallards — https://doi.org/10.5441/001/1.8dc0v84m
- Data from: Unilateral hippocampal lesions and the navigational performance of homing pigeons as revealed by GPS-tracking — https://doi.org/10.5441/001/1.8vt33535
- Data from: Non‐breeding areas and timing of migration in relation to weather of Scottish‐breeding common sandpipers Actitis hypole — https://doi.org/10.5441/001/1.9cj0t65k
- Data from: Thieving rodents as substitute dispersers of megafaunal seeds — https://doi.org/10.5441/001/1.9t0m888q
- Data from: Evaluation of micro-GPS receivers for tracking small-bodied mammals (Brachylagus idahoensis) — https://doi.org/10.5441/001/1.b0g6rq1t
- Data from: Locally adapted migration strategies: Comparing routes and timing of northern wheatears from alpine and lowland Europea — https://doi.org/10.5441/001/1.b285q8gh
- Data from: Defensive fruit metabolites obstruct seed dispersal by altering bat behavior and physiology at multiple temporal scales (Carollia castanea, Carollia perspicillata) — https://doi.org/10.5441/001/1.bc72jg61
- Data from: Study "Arctic fox Herschel - Argos tracking" (Vulpes lagopus) — https://doi.org/10.5441/001/1.c2c52046
- Data from: Pastoralist refugee crisis tests the resilience of open property regime in the Logone Floodplain, Cameroon — https://doi.org/10.5441/001/1.c45f2p05
- Data from: Anosmia impairs homing orientation but not foraging behaviour in free-ranging shearwaters — https://doi.org/10.5441/001/1.c741t5b6
- Data from: Hierarchical multi-grain models improve descriptions of species’ environmental associations, distribution, and abundanc (Tockus deckeni) — https://doi.org/10.5441/001/1.cp97k9j1
- Data from: Only natural local odours allow homeward orientation in homing pigeons released at unfamiliar sites — https://doi.org/10.5441/001/1.dn1b937k
- Data from: The effect of feeding time on dispersal of Virola seeds by toucans determined from GPS tracking and accelerometers (Pteroglossus torquatus, Ramphastos sulfuratus, Ramphastos swainsonii) — https://doi.org/10.5441/001/1.f32gn841
- Data from: Individual tracking reveals long-distance flightpath control in a nocturnally-migrating moth — https://doi.org/10.5441/001/1.f4r24r5r
- Data from: Ecological opportunity leads to the emergence of an alternative behavioural phenotype in a tropical bird (Hylophylax naevioides) — https://doi.org/10.5441/001/1.f7j8vt43
- Data from: Tracking the migration of red-necked stint (Calidris ruficollis) reveals marathon flights and unexpected conservation c — https://doi.org/10.5441/001/1.fd53sn40
- Data from: Study "Switzerland Lausanne - Long term study on migratory movement of Alpine swifts (Apus melba)" (Apus melba) — https://doi.org/10.5441/001/1.ff3138d1
- Data from: Evidence for pre-mnemonic, perceptual neglect of environmental features in hippocampal lesioned pigeons during homing — https://doi.org/10.5441/001/1.fh860r2f
- Data from: Summer precipitation predicts spatial distributions of semiaquatic mammals (Neovison vison) — https://doi.org/10.5441/001/1.gd686078
- Data from: Light-level geolocation reveals wintering distribution, migration routes, and primary stopover locations of an endanger — https://doi.org/10.5441/001/1.h2b30454
- Data from: The social organization of the kinkajou Potos flavus (Procyonidae) (Potos flavus) — https://doi.org/10.5441/001/1.hp37j8cb
- Data from: An integrated approach to modeling grazing pressure in pastoral systems: the case of the Logone Floodplain (Cameroon) — https://doi.org/10.5441/001/1.j682ds56
- Data from: Monthly variations in feeding and activity patterns of the mangabey, Cercocebus albigena (Lydekker) — https://doi.org/10.5441/001/1.k5v5539n
- Data from: A note on the reestablishment of the cheetah population in the Pilanesberg National Park, South Africa (Acinonyx jubatus) — https://doi.org/10.5441/001/1.k6b630mv
- Data from: Acoustic evaluation of behavioral states predicted from GPS tracking: a case study of a marine fishing bat (Myotis vivesi) — https://doi.org/10.5441/001/1.kk3bg2f4
- Data from: Underestimated scale of songbird offshore migration across the south-eastern North Sea during autumn (Acrocephalus schoenobaenus, Erithacus rubecula, Prunella modularis, Sturnus vulg) — https://doi.org/10.5441/001/1.kt323qm0
- Data from: Ideal Free Distributions of mobile pastoralists within multiple seasonal grazing areas — https://doi.org/10.5441/001/1.md069588
- Data from: Study "Movements of the Christmas Island flying fox, Australia" (Pteropus melanotus) — https://doi.org/10.5441/001/1.mn019k4d
- Data from: Movement seasonality in a desert-dwelling bat revealed by miniature GPS loggers (Lavia frons) — https://doi.org/10.5441/001/1.n157b4n8
- Data from: Residency and use of an important nursery habitat, Raja Ampat’s Wayag lagoon, by juvenile reef manta rays (Mobula alfre — https://doi.org/10.5441/001/1.n95c7182
- Data from: Oceanic navigation in Cory’s shearwaters—evidence for a crucial role of olfactory cues for homing after displacement — https://doi.org/10.5441/001/1.nf80477p
- Data from: Migratory routes of red-necked phalaropes Phalaropus lobatus breeding in southern Chukotka revealed by geolocators — https://doi.org/10.5441/001/1.p41784h5
- Data from: Effects of agricultural practices on foraging habitats of a seabird species in the Baltic Sea (Larus canus) — https://doi.org/10.5441/001/1.p44ms6mr
- Data from: Movement patterns of a keystone waterbird species are highly predictable from landscape configuration (Anas platyrhynchos) — https://doi.org/10.5441/001/1.p9c4nc97
- Data from: Ámbito de hogar y actividad circadiana del ocelote (Leopardus pardalis) en la Isla de Barro Colorado, Panamá (Leopardus pardalis) — https://doi.org/10.5441/001/1.pb653nk3
- Data from: The small home ranges and large local ecological impacts of pet cats [United Kingdom] — https://doi.org/10.5441/001/1.pf315732
- Data from: Spatial and temporal characteristics of pastoral mobility in the Far North Region, Cameroon: data analysis and modeling — https://doi.org/10.5441/001/1.pk5ps1r3
- Data from: Where do livestock guardian dogs go? Movement patterns of free-ranging Maremma sheepdogs — https://doi.org/10.5441/001/1.pv048q7v
- Data from: Wind farm turbines cause functional habitat loss for migratory soaring birds (Milvus migrans) — https://doi.org/10.5441/001/1.q23p1t84
- Data from: Large-range movements of neotropical orchid bees observed via radio telemetry (Exaerete frontalis) — https://doi.org/10.5441/001/1.qd2470d6
- Data from: Can one animal represent an entire herd? Modeling pastoral mobility using GPS/GIS technology — https://doi.org/10.5441/001/1.qr133162
- Data from: The gateway to Africa: what determines sea crossing performance of a migratory soaring bird at the strait of Gibraltar? (Milvus migrans) — https://doi.org/10.5441/001/1.r9g07dr8
- Data from: Movements of neotropical understory passerines affected by anthropogenic forest edges in the Brazilian Atlantic Rainfor (Chiroxiphia caudata, Pyriglena leucoptera, Sclerurus scansor) — https://doi.org/10.5441/001/1.rj5sc2bk
- Data from: Ecological impact of inside/outside house cats around a suburban nature preserve — https://doi.org/10.5441/001/1.s6t84pb5
- Data from: Direction matching for sparse movement datasets: determining interaction rules in social groups — https://doi.org/10.5441/001/1.t2212r18
- Data from: Airplane tracking documents the fastest flight speeds recorded for bats (Tadarida brasiliensis) — https://doi.org/10.5441/001/1.td71sn54
- Data from: Locally adapted migration strategies: Comparing routes and timing of northern wheatears from alpine and lowland Europea — https://doi.org/10.5441/001/1.tn4h3kt0
- Data from: Kiawah and Seabrook islands are a critical site for the rufa Red Knot (Calidris canutus rufa) — https://doi.org/10.5441/001/1.vd88t77s
- Data from: Locally adapted migration strategies: Comparing routes and timing of northern wheatears from alpine and lowland Europea — https://doi.org/10.5441/001/1.vp61g6gd
- Data from: Space and resource use by American crow (Corvus brachyrhynchos) in an area endemic for chronic wasting disease (Corvus brachyrhynchos) — https://doi.org/https://doi.org/10.5441/001/1.742
- Data from: Heart rate supports accelerometry as a reliable predictor of energy expenditure in bats (Phyllostomus hastatus) — https://doi.org/https://doi.org/10.5441/001/1.754
- Movement patterns of Peruvian Boobies off Isla Lobos de Tierra 2006 (Sula variegata) — https://doi.org/10.82144/5d3c666e
- At-sea GPS tracks of little penguins (Eudyptula minor) tagged at three colonies around Storm Bay (Boronia Beach, Wedge Island and  (Eudyptula minor) — https://obis.org/dataset/08a645b0-1947-4168-b628-405cdb8e54fc
- DFO NL: The 1954-1993 Newfoundland cod-tagging database spatial-temporal distributions (Gadus morhua) — http://iobis.org/mapper/?resource_id=xxxx
- 2011_RIVIERPRIK - Acoustic telemetry data for river lamprey (Lampetra fluviatilis) in the upper Scheldt river (Belgium) (Lampetra fluviatilis) — https://doi.org/10.14284/429
- Movement patterns of Peruvian Boobies off Isla Lobos de Afuera 2007 (Sula variegata) — https://doi.org/10.82144/89b7d89f
- Tracking Migration and Habitat Use of Greenland Sharks (Somniosus microcephalus) from the Gulf of St.Lawrence to Nunavut (Somniosus microcephalus) — https://doi.org/10.14286/zosthg
- Using Novel Microacoustic Tags to Track Atlantic Salmon (Salmo salar) Parr Movement in Prince Edward Island, Canada (Salmo salar, Salvelinus fontinalis) — https://obis.org/dataset/3ade8007-980a-4f19-b174-ea2ec0340d92
- Tracking of Little Penguins (Eudyptula minor) from Montague and Bowen Islands, New South Wales coast, Australia (2012 - 2014) (Eudyptula minor) — https://obis.org/dataset/473e9343-66e6-43e3-9e16-b56817578a71
- Essington Tags (Metacarcinus magister, Parophrys vetulus) — https://obis.org/dataset/4c7123cc-71cf-4328-90be-f1f69cc0579e
- White shark tagging off New Zealand (Carcharodon carcharias) — https://obis.org/dataset/5a3324ed-aed7-46fd-abf0-9920f8add611
- 2010_PHD_REUBENS - Acoustic telemetry data for Atlantic cod (Gadus morhua) in the C-Power wind farm in the southern North Sea (Bel (Gadus morhua) — https://doi.org/10.14284/437
- Harbor seal (Phoca vitulina) location data from a satellite telemetry tag (ptt id 41821) deployed in the Gulf of Alaska from 2004- (Phoca vitulina) — https://obis.org/dataset/6398b139-fa2d-4a0e-ab6c-ab727d52651b
- Nova Scotia Striped Bass Tracking (Morone saxatilis) — https://obis.org/dataset/6b4ab4ea-939b-4f67-ae3f-abd94ad42423
- Mission Mjøsa, Research Track Water (Osmerus eperlanus, Salmo trutta) — https://doi.org/10.14286/ry84hu
- GPS tracking and dive data from 84 foraging trip tracks of Little Penguins (32 female, 31 male) , Port Campbell, Victoria, Austral (Eudyptula minor) — https://obis.org/dataset/7d6d9150-68a4-4aad-8081-29573eadce66
- UC Davis Ocean Striped Bass migration study (Morone saxatilis) — https://doi.org/10.14286/xqnjqw
- Hering Tags (Oncorhynchus clarkii) — https://obis.org/dataset/bf2ff431-c12b-40ca-9548-218d248c8daf
- Great white shark (Carcharodon carcharias) location data from a satellite telemetry tag (ptt id 45866) deployed in the North Pacif (Carcharodon carcharias) — https://obis.org/dataset/bffcdef2-46ea-4bf8-be44-449124c364e4
- Decadal tracking of Atlantic Bluefin Tuna (Thunnus thynnus) — https://doi.org/10.14286/rw7pra
- Quantifying fish-turbine interactions using new high residency acoustic electronic tagging technology (Alosa pseudoharengus) — https://obis.org/dataset/c7d2898e-68c0-4cae-a23a-6685dad806f6
- False killer whale (Pseudorca crassidens) location data from a satellite telemetry tag (ptt id 77250) deployed in the North Pacifi (Pseudorca crassidens) — https://obis.org/dataset/e13ce9bf-6108-4bda-be64-fbc8d82637cc
- Kennebecasis Basin Salmon Tracking (Salmo salar) — https://doi.org/10.14286/wiwv8g
- False killer whale (Pseudorca crassidens) location data from a satellite telemetry tag (ptt id 77251) deployed in the Hawaiian Isl (Pseudorca crassidens) — https://obis.org/dataset/f2871772-657f-44f5-9e04-6c0f01d75e30
- Using biotelemetry and underwater video within thermal refugia (Salmo salar, Salmo trutta) — https://doi.org/10.14286/rshrnx
- Scottish Salmonid Tracking Project (Salmo salar, Salmo trutta) — https://doi.org/10.14286/0jwwdw
- Tracking Data for Red-Faced Cormorants (Phalacrocorax urile) (Phalacrocorax urile) — https://doi.org/10.5066/P902U2RO
- Tracking Data for Black Brant (Branta bernicla nigricans) (ver 2.0, April 2025) — https://doi.org/10.5066/P134RIKG

### Rejected for licence

- 2022_MoveApps_Koelzsch_Roost_and_Foraging_Site_Extraction — licence: '' — https://doi.org/10.5441/001/1.5631hv19/2
- OTN Canada Sable Island Grey Seal Bioprobes - Tag Release Metadata (OBIS, rights: 'This [DATA(BASE)-NAME] is made available under the Open Data Commons Attribution License: http://www.opendatacommons.org/licenses/by/1.0/.')
- OTN Nova Scotia Power - Tag Release Metadata (OBIS, rights: 'This [DATA(BASE)-NAME] is made available under the Open Data Commons Attribution License: http://www.opendatacommons.org/licenses/by/1.0/.')
- OTN Gilbert Bay Telemetry - Tag Release Metadata (OBIS, rights: 'This [DATA(BASE)-NAME] is made available under the Open Data Commons Attribution License: http://www.opendatacommons.org/licenses/by/1.0/.')
- OTN Mortality, Movements, and Migration Timing of Age-0 Cowichan Chinook Salmon Tagged in the Southern Gulf Islands in Fall 2017 - (OBIS, rights: 'This [DATA(BASE)-NAME] is made available under the Open Data Commons Attribution License: http://www.opendatacommons.org/licenses/by/1.0/.')
- OTN St. Anns Bank Species Tracking Study - Tag Release Metadata (OBIS, rights: 'This [DATA(BASE)-NAME] is made available under the Open Data Commons Attribution License: http://www.opendatacommons.org/licenses/by/1.0/.')
- Movement ecology of Brown Pelican in the Gulf of Mexico, 2013-2016 — no licence statement on the record (rights: 'The authors of these data require that data users contact them regarding intended use and to assist with understanding l') — https://www.sciencebase.gov/catalog/item/59710ed2e4b0d1f9f065c3cf
- At-Sea Ranging Behavior of Seabirds Breeding in the Main Hawaiian Islands: Bio-logger Data Release (ver. 2.0, May 2020) — no licence statement on the record (rights: 'The authors of these data require that data users contact them regarding intended use and to assist with understanding l') — https://www.sciencebase.gov/catalog/item/5b6cded4e4b0f5d578752dcf
- Satellite tracking data for post-nesting green turtles from Northwest Florida (2002-2020) — no licence statement on the record (rights: '') — https://www.sciencebase.gov/catalog/item/625eef59d34e85fa62b7f891
- Tracking Data for Lesser Scaup (Aythya affinis) — no licence statement on the record (rights: '') — https://www.sciencebase.gov/catalog/item/65b99666d34e18c6baf2c297
- Alaska Shorebird Migration Tracking Study — no licence statement on the record (rights: '') — https://www.sciencebase.gov/catalog/item/663ac815d34e77890839b2c3
- Alaska Landbird Program Migratory Tracking Collection — no licence statement on the record (rights: '') — https://www.sciencebase.gov/catalog/item/67ae5070d34e3f09c0e0f2dc

### Set aside: modelled positions

Datasets whose positions are the output of a model (state-space or random-walk smoothing, geolocation model estimates), not fixes. Not used, whatever the licence.

- Data from: Suite of simple metrics reveals common movement syndromes across vertebrate taxa — readme: the tracks were resampled to one hour and the Argos data smoothed with a state-space model (R package crawl) to hourly position estimates — https://doi.org/10.5441/001/1.hm5nk220
- Pop-up satellite archival tagging data of Atlantic bluefin tuna in the Gulf of Lions, Northwestern Mediterranean Sea (Zenodo, CC B — the fish positions are GPE3 output (the tag maker's state-space geolocation model); the only fixes in the archive are Argos locations of the tags after they came off — https://doi.org/10.5281/zenodo.6477701
- Tracking Data for Black Brant (Branta bernicla nigricans), light-level geolocator child item (USGS, CC0) — estimated locations given as minimum, median, mean and maximum with credible limits: model estimates — https://doi.org/10.5066/P134RIKG
- Polar Bear Continuous Time-Correlated Random Walk (CTCRW) Location Data, Chukchi and Southern Beaufort Seas (USGS) — random-walk model output by title; the observed Argos and GPS fixes of the same bears were read instead — https://www.sciencebase.gov/catalog/item/6442f19cd34ee8d4ade8eb13
- Walrus Bayesian State-space Model Output from the Bering Sea and Chukchi Sea, 2008-2012 (USGS) — state-space model output by title; the observed Argos fixes were read instead — https://www.sciencebase.gov/catalog/item/57a27e0de4b006cb455540b1
- Satellite tracking data for post-nesting green turtles from Northwest Florida (2002-2020) (USGS) — the table is state-space model output (C_mydas_SSM.csv); the record also carries no licence statement — https://doi.org/10.5066/P9V4TIUB
- Master GeoLocator Data Package and other GeoLocator Data Packages (Zenodo, CC BY 4.0) — not opened: in this package format the positions are in paths.csv, paths reconstructed by a pressure and light model, not fixes — https://doi.org/10.5281/zenodo.18187093

### Errors

- Movebank repository: Data from: The effect of feeding time on dispersal of Virola seeds by toucans determined from GPS tracking and accelerom — RuntimeError('transfer failed: Toucan.csv')
- OBIS: DFO Maritimes - Groundfish and Small Pelagic Tagging database. 1953-1999 — ValueError('day is out of range for month')

### Not read

Movebank repository packages left unread because their files are large and the species already had at least four good individuals from other packages:

- Data from: Study "LifeTrack White Stork Rheinland-Pfalz" (2015-2023) (Ciconia ciconia) — https://doi.org/10.5441/001/1.4192t2j4_2
- Data from: Migration of red-backed shrikes from the Iberian Peninsula: optimal or sub-optimal detour? (Lanius collurio) — https://doi.org/10.5441/001/1.32m2335q
- Data from: Longer days enable higher diurnal activity for migratory birds [Himalayan griffons] (Gyps himalayensis) — https://doi.org/10.5441/001/1.4n2501f5
- Data from: Study "LifeTrack White Stork SW Germany" (2013-2023) (Ciconia ciconia) — https://doi.org/10.5441/001/1.ck04mn78_2
- Data from: Early arrival at breeding grounds: causes, costs and a trade-off with overwintering latitude (Ciconia ciconia) — https://doi.org/10.5441/001/1.v8d24552
- Data from: Wind estimation based on thermal soaring of birds (Ciconia ciconia) — https://doi.org/10.5441/001/1.bj96m274
- Data from: Study "LifeTrack White Stork Vorarlberg" (2016-2023) (Ciconia ciconia) — https://doi.org/10.5441/001/1.71r7pp6q_2
- Data from: Study "Common Crane Lithuania GPS, 2015-2016" (Grus grus) — https://doi.org/10.5441/001/1.604
- Data from: The price of being late: short- and long-term consequences of a delayed migration timing [control birds] (Ciconia ciconia) — https://doi.org/10.5441/001/1.271
- Data from: White-crested Elaenias (Elaenia albiceps chilensis) breeding across Patagonia exhibit similar spatial and temporal move (Elaenia albiceps) — https://doi.org/10.5441/001/1.325
- Data from: Study "Northern Gannet Breeding Season GPS Data from Cape St. Mary's, NL, Canada: 2019 to 2022" (Morus bassanus) — https://doi.org/10.5441/001/1.5km7v2s3
- Data from: Study "LifeTrack White Stork Oberschwaben" (2014-2023) (Ciconia ciconia) — https://doi.org/10.5441/001/1.c42j3js7_2
- Data from: Flyway connectivity and exchange primarily driven by moult migration in geese [North Sea population] (Anser albifrons) — https://doi.org/10.5441/001/1.ct72m82n
- Data from: Behavioural flexibility in an Arctic seabird using two distinct marine habitats to survive the energetic constraints of (Uria lomvia) — https://doi.org/10.5441/001/1.81bs0nf7
- Data from: Goose parents lead migration V (Anser albifrons) — https://doi.org/10.5441/001/1.ms87s2m6
- Data from: Study "GPS telemetry of Common Cranes, Sweden" (Grus grus) — https://doi.org/10.5441/001/1.597
- Data from: Fitness, behavioral, and energetic trade-offs of different migratory strategies in a partially migratory species (Ciconia ciconia) — https://doi.org/10.5441/001/1.283
- Data from: The price of being late: short- and long-term consequences of a delayed migration timing [naturally-timed birds] (Ciconia ciconia) — https://doi.org/10.5441/001/1.277
- Data from: Human selection of elk behavioural traits in a landscape of fear (Cervus elaphus) — https://doi.org/10.5441/001/1.j484vk24
- Data from: Individual environmental niches in mobile organisms (Ciconia ciconia) — https://doi.org/10.5441/001/1.rj21g1p1
- Data from: Study "LifeTrack White Stork Kosova" (Ciconia ciconia) — https://doi.org/10.5441/001/1.s367rd3k
- Data from: Study "LifeTrack White Stork Bavaria" (2014-2023) (Ciconia ciconia) — https://doi.org/10.5441/001/1.v1cs4nn0_2
- Data from: Timing is critical: consequences of asynchronous migration for the performance and destination of a long-distance migra (Ciconia ciconia) — https://doi.org/10.5441/001/1.137cn005
- Data from: Flight behaviour of Red Kites within their breeding area in relation to local weather variables: conclusions with regar (Milvus milvus) — https://doi.org/10.5441/001/1.338
- Data from: Longer days enable higher diurnal activity for migratory birds [greater white-fronted geese] (Anser albifrons) — https://doi.org/10.5441/001/1.254rd102
- Data from: Influence of sea ice concentration, sex, and chick age on foraging flexibility and success in an Arctic seabird (Uria lomvia) — https://doi.org/10.5441/001/1.341
- Data from: Full-year tracking suggests endogenous control of migration timing in a long-distance migratory songbird (Lanius collurio) — https://doi.org/10.5441/001/1.7mf48770
- Data from: Study "Ya Ha Tinda elk project, Banff National Park, 2001-2020 (females)" (Cervus elaphus) — https://doi.org/10.5441/001/1.5g4h5t6c
- Data from: The price of being late: short- and long-term consequences of a delayed migration timing [delayed birds] (Ciconia ciconia) — https://doi.org/10.5441/001/1.276
- Data from: Study "Bobcat habitat connectivity study in central California" (Lynx rufus) — https://doi.org/10.5441/001/1.323
- Data from: Study "LifeTrack Ducks Lake Constance" (Anas platyrhynchos) — https://doi.org/https://doi.org/10.5441/001/1.721

Large Movebank repository packages left unread because the study is not about a seasonal journey (foraging, home range, behaviour, captive or domestic animals):

- Data from: Factors influencing foraging search efficiency: Why do scarce lappet-faced vultures outperform ubiquitous white-backed  (Torgos tracheliotus, Gyps africanus) — https://doi.org/10.5441/001/1.mf903197
- Data from: Factors influencing foraging search efficiency: Why do scarce lappet-faced vultures outperform ubiquitous white-backed  (Gyps africanus, Torgos tracheliotus) — https://doi.org/10.5441/001/1.pr1vj29n
- Data from: Study "Common Ravens in the Eastern Alps" [2017-2020] (Corvus corax) — https://doi.org/10.5441/001/1.22nd28v7
- Data from: Right hemisphere advantage in the development of route fidelity in homing pigeons (Columba livia) — https://doi.org/10.5441/001/1.245kb7r6
- Data from: GPS-profiling of retrograde navigational impairments associated with hippocampal lesion in homing pigeons (Columba livia) — https://doi.org/10.5441/001/1.vr6d4p42
- Data from: High foraging site fidelity and spatial segregation among individual great black-backed gulls (Larus marinus) — https://doi.org/10.5441/001/1.ht5jf68h
- Data from: The small home ranges and large local ecological impacts of pet cats [New Zealand] (Felis catus) — https://doi.org/10.5441/001/1.8q8m8q2f
- Data from: The spatiotemporal properties of artificial feeding schemes influence the post-fledging movement of Egyptian Vultures (Neophron percnopterus) — https://doi.org/10.5441/001/1.318
- Data from: Study "Collective movement in wild baboons" (Papio anubis) — https://doi.org/10.5441/001/1.3q2131q5
- Data from: More grazing, more damage? Assessed yield loss on agricultural grassland relates non-linearly to goose grazing pressure (Branta leucopsis, Anser albifrons, Anser anser) — https://doi.org/10.5441/001/1.fk899541
- Data from: The characteristic time scale of perceived information for decision-making: departure from thermal columns in soaring b (Gyps fulvus) — https://doi.org/10.5441/001/1.46t5141d
- Data from: Thermal soaring in tropicbirds suggests that diverse seabirds may use this strategy to reduce flight costs (Phaethon rubricauda) — https://doi.org/10.5441/001/1.251
- Data from: Why do kestrels soar? (Falco naumanni) — https://doi.org/10.5441/001/1.sj8t3r11
- Data from: Deconstructing the flight paths of hippocampal-lesioned homing pigeons as they navigate near home offers insight into s (Columba livia) — https://doi.org/10.5441/001/1.fs61hr7v
- Data from: Turbulence causes kinematic and behavioural adjustments in a flapping flier (Columba livia) — https://doi.org/10.5441/001/1.284
- Data from: Homing pigeons only navigate in air with intact environmental odours: a test of the olfactory activation hypothesis wit (Columba livia) — https://doi.org/10.5441/001/1.q8b02dc5
- Data from: Study "Vultures Acopian Center USA GPS" (2003-2021) (Cathartes aura, Coragyps atratus) — https://doi.org/10.5441/001/1.f3qt46r2
- Data from: Importance of the hippocampus for the learning of route fidelity in homing pigeons (Columba livia) — https://doi.org/10.5441/001/1.6v5c77t3
- Data from: The small home ranges and large local ecological impacts of pet cats [Australia] (Felis catus) — https://doi.org/10.5441/001/1.289p5s77
- Data from: Shearwaters know the direction and distance home but fail to encode intervening obstacles after free-ranging foraging t (Puffinus puffinus) — https://doi.org/10.5441/001/1.k20j58qt
- Data from: Flexible characterization of animal movement pattern using net squared displacement and a latent state model (Chelonoidis donfaustoi, Chelonoidis hoodensis, Chelonoidis porteri) — https://doi.org/10.5441/001/1.356nb5mf
- Data from: Right hemisphere advantage in the development of route fidelity in homing pigeons (Columba livia) — https://doi.org/10.5441/001/1.73h2s043
- Data from: Study "American Herring Gulls - GPS - Lobster Bay, Southwest Nova Scotia, Canada" (Larus smithsonianus) — https://doi.org/10.5441/001/1.292
- Data from: Consistent long-distance foraging flights across years and seasons at colony level in a neotropical bat [2021-2022] (Phyllostomus hastatus) — https://doi.org/10.5441/001/1.321
- Data from: Migration triggers in a large herbivore: Galápagos giant tortoises navigating resource gradients on volcanoes (Chelonoidis donfaustoi, Chelonoidis hoodensis, Chelonoidis porteri) — https://doi.org/10.5441/001/1.6gr485fk
- Data from: Spur-winged lapwings show spatial behavioral types with different mobility and exploration between urban and rural indi (Vanellus spinosus) — https://doi.org/10.5441/001/1.629
- Data from: Wild goose chase: geese flee high and far, and with aftereffects from New Year’s fireworks (Anser albifrons, Anser brachyrhynchus, Anser fabalis, Branta leucopsis) — https://doi.org/10.5441/001/1.g51fs0jv
- Data from: Migrating curlews on schedule: departure and arrival patterns of a long-distance migrant depend on time and breeding lo (Numenius arquata) — https://doi.org/10.5441/001/1.715k46g2
- Data from: Shared decision-making drives collective movement in wild baboons (Papio anubis) — https://doi.org/10.5441/001/1.kn0816jn
- Data from: Identifying volatile organic compounds used for olfactory navigation by homing pigeons (Columba livia) — https://doi.org/10.5441/001/1.7n747m19
- Data from: Multi-scale movement syndromes for comparative analyses of animal movement patterns (Ateles geoffroyi, Cebus capucinus, Nasua narica, Potos flavus, Pecari tajacu) — https://doi.org/10.5441/001/1.295
- Data from: The small home ranges and large local ecological impacts of pet cats [United States] (Felis catus) — https://doi.org/10.5441/001/1.bg0v5531
- Data from: Multidimensional differentiation in foraging resource use during breeding of two sympatric raptors: space, habitat type (Buteo rufinus, Circaetus gallicus) — https://doi.org/10.5441/001/1.c6q8353q
- Data from: Study "Lowland tapirs, Tapirus terrestris, in Southern Brazil" (Tapirus terrestris) — https://doi.org/10.5441/001/1.03ck4s52
- Data from: Study "Tracking of Caspian Terns (Hydroprogne caspia) in the Swedish Baltic Sea 2017-2020" (Hydroprogne caspia) — https://doi.org/10.5441/001/1.hg1v55ct
- Data from: Pigeons remember visual landmarks after one release and rely upon them more if they are anosmic (Columba livia) — https://doi.org/10.5441/001/1.702j854s
- Data from: Allometric and temporal scaling of movement characteristics in Galapagos tortoises (Chelonoidis donfaustoi, Chelonoidis hoodensis, Chelonoidis porteri) — https://doi.org/10.5441/001/1.2cp86266
- Data from: Early life and acquired experiences interact in shaping migratory and flight behaviors (Neophron percnopterus) — https://doi.org/10.5441/001/1.298
- Data from: Dynamic body acceleration increases by 20% during flight ontogeny of greylag geese (Anser anser) (Anser anser) — https://doi.org/10.5441/001/1.1n4d187p
- Data from: Study "Audubon Canyon Ranch egret telemetry project" (Ardea alba) — https://doi.org/10.5441/001/1.641
- Data from: Study "GPS tracking of white-tailed deer in western Virginia" (Odocoileus virginianus) — https://doi.org/10.5441/001/1.718
- Data from: Study "GPS tracking of wild turkeys in the southeastern US" (Meleagris gallopavo) — https://doi.org/10.5441/001/1.671
- Data from: Study "Multi-Scale Spatial and Movement Ecology of Gray Hawks in a Fragmented Subtropical Landscape" (Buteo plagiatus) — https://doi.org/https://doi.org/10.5441/001/1.664
- Data from: Study "Vultures tagged in the southeastern United States" [part] (Cathartes aura, Coragyps atratus) — https://doi.org/10.5441/001/1.666
- Data from: Study "Common Ravens - Yellowstone" (Corvus corax) — https://doi.org/10.5441/001/1.653
- Data from: Behavioural traits of individual homing pigeons, Columba livia f. domestica, in their homing flights (Columba livia) — https://doi.org/10.5441/001/1.pk8g6s2h
- Data from: Development of the navigational system in homing pigeons: increase in complexity of the navigational map (Columba livia) — https://doi.org/10.5441/001/1.41c87nh1
- Data from: Fine-scale assessment of home ranges and activity patterns for resident black vultures (Coragyps atratus) and turkey vu (Cathartes aura, Coragyps atratus) — https://doi.org/10.5441/001/1.67f77j31
- Data from: Homing pigeons only navigate in air with intact environmental odours: a test of the olfactory activation hypothesis wit (Columba livia, Columba livia) — https://doi.org/10.5441/001/1.2sr7mm39

OBIS: 80 of the 561 tracking-like datasets are OBIS-SEAMAP summaries "aggregated per 1-degree cell" — cell counts, not tracks — and cannot be used.

OBIS datasets with an open licence but no individual identifier on the records (so fixes cannot be joined into journeys), or not tracking data at all:

- New Zealand research tagging database (411926 records)
- Argos PTT Tracking Database (213488 records)
- ANTAVIA TrackingKing (102454 records)
- British Antarctic Survey Argos satellite tracking data (53176 records)
- Tagged Seal Location Data from SOGLOBEC (41676 records)
- Amplicon 18S rRNA Illumina TAGs from Malaspina Bathypelagic samples (26258 records)
- Satellite-tracking of loggerhead sea turtles tracked from western Mediterranean (24125 records)
- Eulachon migration bottom trawl surveys (19780 records)
- Tracking  speartooth sharks (Glyphis glyphis) and  bull sharks (Carcharhinus leucas), Wenlock and Ducie rivers, Cape York, Australia (2014-2 (15807 records)
- Popup satellite archival tag (PSAT) time series of 24 Kerguelen sandpaper skates (Bathyraja irrasa) caught around Heard Island, Southern Oce (12939 records)
- Amplicon 16S rRNA Illumina TAGs from Malaspina Bathypelagic samples (12385 records)
- ClimateFish: A database to track the abundance of selected coastal fish species as candidate indicators of climate change (10949 records)
- TOPP Summary of SSM-derived Telemetry (10692 records)
- Northern Pelagic Shark Tagging Data 1983-1985 (releases), 1983-1997 (recaptures), tropical waters of Australia (10521 records)
- School and gummy shark tagging by CSIRO in southern Australia: 1947-1956 (7089 records)
- BOEM Sperm Whale Seismic Study (SWSS) S-Tag sperm whale trackings 2002-2004 (2068 records)
- Gray Whales Count annual survey of northbound migration in Santa Barbara Channel, California 2011-2012 (1965 records)
- TOPP northern elephant seal (Mirounga angustirostris) ARGOS satellite tracking (1445 records)
- BOEM Sperm Whale Seismic Study (SWSS) MPS sperm whale trackings 2004-2005 (1121 records)
- Tidal migration of nematodes on an estuarine tidal flat in the Western Scheldt (1102 records)
- Diving into the vertical dimension of elasmobranch movement ecology (2000-2019) (981 records)
- SCANS II cetacean sightings on tracker platform of vessel surveys 2005 (967 records)
- BOEM Sperm Whale Seismic Study (SWSS) S-Tag cetacean sightings 2005 (708 records)
- CODA cetacean sightings on tracker platform of vessel surveys 2007 (525 records)
- Ionian Sea mega-fauna monitoring employing a sailing vessel along random tracks from 2008 to 2018 (384 records)
- Abatus Microsatellites data set 2009/13 (249 records)
- BOEM Sperm Whale Seismic Study (SWSS) S-Tag cetacean sightings 2002-2004 (211 records)
- Protists tag sequencing of 18S rRNA HV 9 (198 records)
- White shark (Carcharodon carcharias) tagging along eastern Australia (2007-2017) (77 records)
- Crown-of-thorns starfish movement and feeding electivity data, Great Barrier Reef, Australia (2015) (58 records)
- Tracking tag deployments of two species of hammerhead sharks, Australia (2016-2018) (14 records)
- Oceanic migration of tropical Pacific eels from Vanuatu (12 records)

OBIS: 183 further single-deployment datasets (Animal Telemetry Network seals and others) were skipped because the species already had its thirty largest deployments read.

GBIF: the keyword search returned 2170 occurrence datasets; 0 carry organism ids. Those also served by OBIS were read there; of the rest only the ones named in `gbif-datasets.txt` were read (the occurrence API returns about 5 KB a record, too heavy for whole-dataset reads on this connection).

GBIF, second pass: the category "Tracking" lists 444 occurrence datasets, all under CC0, CC BY or CC BY-NC. 161 are also served by OBIS under the same id or title and were left to the OBIS pass; 177 more are OBIS-SEAMAP summaries "aggregated per 1-degree cell"; of the rest 47 carry an organismID on their records. From these the Laysan and black-footed albatross datasets were read (through OBIS, their GBIF archive host not answering). Not read from GBIF in this pass (not checked one by one: some are OBIS-SEAMAP datasets that the OBIS pass read under another id; the others were passed over because the species already has tracks or is not a migrant):

- A pilot study on the home range and movement patterns of the Andean Fox Lycalopex culpaeus (Molina, 1782) in Cotopaxi Na (CC0, 2796 records) — https://www.gbif.org/dataset/a7f34a75-3932-41c9-acda-1ae854c4e830
- ARMENIAN_GULL - Armenian gulls (Larus armenicus, Laridae) breeding in Sevan National Park and Lake Arpi National Park (A (CC0, 60504 records) — https://www.gbif.org/dataset/3a3c40ec-fb9b-4de3-aa32-4c8a2e101d16
- Adult female loggerhead turtles around Japan 1999 (CC BY-NC 4.0, 251 records) — https://www.gbif.org/dataset/9ad9750a-e1ec-4764-99a5-3694e9cbaff9
- BOP_RODENT - Rodent specialized birds of prey (Circus, Asio, Buteo) in Flanders (Belgium) (CC0, 473339 records) — https://www.gbif.org/dataset/e2fb42ca-e408-4aa2-a7bd-a9bb4ddcc83a
- CREX_VLAANDEREN - Corn crakes (Crex crex, Rallidae) in Flanders (Belgium) (CC0, 4896 records) — https://www.gbif.org/dataset/299e7998-73f0-42ff-9fb7-d8a5a0cc44d1
- CURLEW_VLAANDEREN - Eurasian curlews (Numenius arquata, Scolopacidae) breeding in Flanders (Belgium) (CC0, 127105 records) — https://www.gbif.org/dataset/88216808-1942-44ed-b059-b576bf79a28e
- DECAF - AUTEC Beaked Whales - Multiple Sensors - DTag (CC BY 4.0, 51245 records) — https://www.gbif.org/dataset/bbd71c1c-c505-4669-8d81-afe56aca2779
- Datos de telemetría GPS de dos especies de mamíferos en el municipio de Envigado (CC BY-NC 4.0, 560 records) — https://www.gbif.org/dataset/d498a3ee-3ba1-4705-ab05-7def98fa8db4
- Duke Albatross 1997-1999 (CC BY-NC 4.0, 543 records) — https://www.gbif.org/dataset/2f12f211-ccdc-46c3-9d9e-00d155ddd6af
- EWT: Carnivore Conservation Programme Cheetah Tracking Data (CC BY 4.0, 3165 records) — https://www.gbif.org/dataset/77b04b75-97f5-4d3c-9184-8cc5c12d71ae
- Foraging behaviour in the Short-Tailed Shearwater (Puffinus tenuirostris) using GPS, Bass Strait, Australia (2012) (CC BY-NC 4.0, 13984 records) — https://www.gbif.org/dataset/8762d14a-8bcd-4069-94f0-44f1cf4f33b5
- Griffon Vulture movement on the Balkans (CC BY 4.0, 973808 records) — https://www.gbif.org/dataset/882161ab-5a7a-4206-b757-3f3383f4f363
- Gulf Green Turtle Project 2016-2019 (CC BY 4.0, 7783 records) — https://www.gbif.org/dataset/168b9ded-4005-4f9b-b43c-5db0e8bee2ac
- HG_JUVENILE - Juvenile herring gulls (Larus argentatus, Laridae) hatched at the southern North Sea coast (Belgium) (CC0, 834960 records) — https://www.gbif.org/dataset/0b499d5e-c359-4cce-b817-d6f588988441
- HG_OOSTENDE - Herring gulls (Larus argentatus, Laridae) breeding at the southern North Sea coast (Belgium) (CC0, 1128704 records) — https://www.gbif.org/dataset/6c860eb3-83ba-48c3-9328-a7b3c7a3c7b4
- HG_TEXEL - Herring gulls (Larus argentatus, Laridae) breeding in Texel (the Netherlands) (CC0, 371173 records) — https://www.gbif.org/dataset/0fbb0a64-f8ae-4cb2-9045-c992f3ea45c9
- H_GRONINGEN - Western marsh harriers (Circus aeruginosus, Accipitridae) breeding in Groningen (the Netherlands) (CC0, 65022 records) — https://www.gbif.org/dataset/5124534e-2d9c-46b7-a857-e0012821526b
- Home range and core range of little penguins in Port Phillip Bay, Victoria, Australia (2008 - 2012) (CC BY-NC 4.0, 22220 records) — https://www.gbif.org/dataset/ef835a72-1a73-4a4d-b913-038df224a625
- Jaguar Movement Database: a GPS-based movement dataset of the apex predator in Neotropics (CC BY 4.0, 134690 records) — https://www.gbif.org/dataset/06e98c3e-2801-4d29-8e81-943a13bb3785
- LBBG_ADULT - Lesser black-backed gulls (Larus fuscus, Laridae) breeding in Belgium (CC0, 401128 records) — https://www.gbif.org/dataset/df50c722-070a-4c6a-a260-3a186ce72fe1
- LBBG_IJMUIDEN - Lesser black-backed gulls (Larus fuscus, Laridae) breeding in IJmuiden (the Netherlands) (CC0, 167461 records) — https://www.gbif.org/dataset/72577146-ed50-4498-88c1-706bfd566c3a
- LBBG_JUVENILE - Juvenile lesser black-backed gulls (Larus fuscus, Laridae) and herring gulls (Larus argentatus, Laridae) (CC0, 329946 records) — https://www.gbif.org/dataset/83de99ee-92bd-4dc2-a038-a4856f13cd29
- LBBG_SCHIERMONNIKOOG - Lesser black-backed gulls (Larus fuscus, Laridae) breeding in Schiermonnikoog (the Netherlands) (CC0, 332008 records) — https://www.gbif.org/dataset/33161db6-23ea-44a9-9e7c-7f1799f5fc38
- LBBG_TEXEL - Lesser black-backed gulls (Larus fuscus, Laridae) breeding in Texel (the Netherlands) (CC0, 1034286 records) — https://www.gbif.org/dataset/02e621d9-0f35-4d5c-85f0-210f98cfdead
- LBBG_ZEEBRUGGE - Lesser black-backed gulls (Larus fuscus, Laridae) breeding at the southern North Sea coast (Belgium and (CC0, 1801214 records) — https://www.gbif.org/dataset/355b8ff9-7bd9-49c3-92af-f6741b8bd0cb
- Locations of seals in Patagonian Large Marine Ecosystem (OBIS South America, AR-OBIS, Sub-node) (CC BY-NC 4.0, 4054 records) — https://www.gbif.org/dataset/83ca97e6-f762-11e1-a439-00145eb45e9a
- MEDGULL_ANTWERPEN - Mediterranean gulls (Ichthyaetus melanocephalus, Laridae) breeding near Antwerp (Belgium) (CC0, 236855 records) — https://www.gbif.org/dataset/ebce3c1f-4307-4539-afb2-3876ec9ae737
- MH_ANTWERPEN - Western marsh harriers (Circus aeruginosus, Accipitridae) breeding near Antwerp (Belgium) (CC0, 42737 records) — https://www.gbif.org/dataset/e347ea47-db3f-4c47-8771-ea562330382c
- MH_WATERLAND - Western marsh harriers (Circus aeruginosus, Accipitridae) breeding near the Belgium-Netherlands border (CC0, 71828 records) — https://www.gbif.org/dataset/66e0553e-75f6-49de-b614-22efd9fbf6e9
- O_AMELAND - Eurasian oystercatchers (Haematopus ostralegus, Haematopodidae) breeding on Ameland (the Netherlands) (CC0, 80869 records) — https://www.gbif.org/dataset/a700359e-a4fa-47d2-9bca-0b8500528cea
- O_ASSEN - Eurasian oystercatchers (Haematopus ostralegus, Haematopodidae) breeding in Assen (the Netherlands) (CC0, 5827 records) — https://www.gbif.org/dataset/226421f2-1d29-4950-901c-aba9d0e8f2bc
- O_BALGZAND - Eurasian oystercatchers (Haematopus ostralegus, Haematopodidae) wintering on Balgzand (the Netherlands) (CC0, 109032 records) — https://www.gbif.org/dataset/833c03c5-fc23-4e77-8689-4e97fcce96f0
- O_SCHIERMONNIKOOG - Eurasian oystercatchers (Haematopus ostralegus, Haematopodidae) breeding on Schiermonnikoog (the Net (CC0, 171132 records) — https://www.gbif.org/dataset/361adb42-c1ea-46ed-979c-281ef027cf8f
- O_VLIELAND - Eurasian oystercatchers (Haematopus ostralegus, Haematopodidae) breeding and wintering on Vlieland (the Net (CC0, 656050 records) — https://www.gbif.org/dataset/cd15902d-3ded-41c2-893d-8840e146cbb3
- O_WESTERSCHELDE - Eurasian oystercatchers (Haematopus ostralegus, Haematopodidae) breeding in East Flanders (Belgium) (CC0, 15230 records) — https://www.gbif.org/dataset/20bbd36e-d1a1-4169-8663-59feaa2641c0
- RRP_VLAANDEREN - Rose-ringed parakeets (Psittacula krameri) breeding in Ghent (Belgium) (CC0, 84 records) — https://www.gbif.org/dataset/22d1882b-1395-43c0-86de-1c7a5dcca216
- Rock ptarmigan (Lagopus muta) radio telemetry in Lierne, Norway (CC BY 4.0, 378 records) — https://www.gbif.org/dataset/b848f1f3-3955-4725-8ad8-e711e4a9e0ac
- SMRU Grey Seal UK 1991-1993 (CC BY-NC 4.0, 9449 records) — https://www.gbif.org/dataset/6b33d7c4-d66b-4856-8297-117477639c3e
- SPOONBILL_VLAANDEREN - Eurasian spoonbills (Platalea leucorodia, Threskiornithidae) in Flanders (Belgium) (CC0, 112465 records) — https://www.gbif.org/dataset/6850e626-46fd-4843-a391-2c06b069a940
- TURTUR_VLAANDEREN - European turtle doves (Streptopelia turtur, Columbidae) breeding in Flanders (Belgium) (CC0, 7402 records) — https://www.gbif.org/dataset/256134b5-93d9-4928-8a4f-aea0cb5b4182
- nsmk_bird_ob_2019 (CC BY-NC 4.0, 52850 records) — https://www.gbif.org/dataset/9e055800-e83e-4769-82c2-a0602bf3d4b9

