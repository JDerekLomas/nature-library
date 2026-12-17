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
- **GBIF**. The occurrence API returns about 5 KB a record and was too slow here for whole datasets; the datasets named in `gbif-datasets.txt` were read from their Darwin Core archives instead. `03a_list_gbif.py` only searches titles; its facet pass (which datasets carry organism ids) was stopped before it finished.
- **Australian Antarctic Data Centre** direct download of the Antarctic tracking data: the portal is a JavaScript application with no plain file link found; the same data were read through OBIS.
- **Dryad / other Zenodo records**: not searched systematically.

## Known limits

- Argos fixes of poor location class are kept unless the publisher flagged them or they break a speed rule; Argos tracks can show errors of tens of kilometres, a few of hundreds.
- Geolocator tracks carry `smoothed: true` and should be drawn and described as approximate (error of the order of 200 km; no positions for six weeks around each equinox).
- Sampled datasets (large Movebank packages, OBIS datasets over 100,000 records) give real fixes but not every fix of every animal; "first fix of the day" is then the first among those read.
- The tag type comes from the Movebank `sensor-type` column where there is one. For OBIS and GBIF datasets it is inferred from the dataset title or the sampling protocol on the records; where the title says nothing, `04b_obis_tags.py` reads the dataset's abstract from OBIS and looks for the words there (`cache/obis-tags.json` keeps the sentence each answer rests on). A few datasets are ruled by hand in `tag-overrides.json`, with the reason. Pop-up archival tags on fishes and sharks position by light and are filed as `geolocator`, so the geolocator rules apply to them. The tag stays `other` where nothing says or where a dataset mixes tag types without marking the records. This matters because a geolocator dataset filed as `other` escapes the geolocator rules: the white-necked petrel and little penguin datasets are the ones left in that state.
- Acoustic tags are only heard near a receiver, and tag codes are reused between studies, so a detection far from the study area can be someone else's animal. The acoustic rules above remove the plain cases (Newfoundland cod "heard" in California, sea trout 430 km away and back within a day, single detections a thousand kilometres off). Tracks and datasets seen to be wrong on review are also left out by hand in `exclude.json`, each with its reason (list under "Tracks left out by hand"). What remains are journeys heard in steps of under 500 km (salmon from Cape Breton to Labrador, bull and tiger sharks along the coast of South Africa and Mozambique, blue sharks on the Scotian Shelf). They look like known movements but have not been checked against the publishing studies. Treat acoustic tracks as the weakest in the set.
- English names come from the Movebank repository's taxon records, otherwise the most frequent English vernacular name in GBIF; a few are corrected by hand in `name-overrides.json` (the repository lists the king vulture as "Hermit Warbler"). Scientific names are GBIF backbone accepted names. The American goshawk is left out: GBIF matches *Astur atricapillus* to an unplaced *Falco atricapillus*, and its tagged birds did not migrate.
- Many files are of animals that move but do not migrate (deer, carnivores, some vultures and ducks with a greatest distance of 50 to 300 km). They pass the 50 km rule and are kept; `maxKm` in the index tells them apart.
- Tracks of released, rehabilitated or translocated animals are not separated from wild ones.
