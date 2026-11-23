# Safety, safeguarding and age-appropriateness check

Checked 19 November 2026. Scope: `data/school/methods.json` (25 field methods), all 156 lessons in `data/school/grades/*.json`, `data/school/framework.json`, the rules in `data/school/SCHEMA.md`, and the teacher-facing safety page (the English `safety` object in `src/i18n/s/school.ts`).

## Verdict

Publishable once three things are done. Nothing in Kindergarten to Grade 10 is unsafe as written: no lesson tastes anything, handles a vertebrate, a nest or an egg, photographs a pupil, asks a pupil for an account or an address, or runs longer than its age band allows.

1. **Grade 11, Unit 3 needs one fix before it is published.** `g11-u3-l2-grading-a-remedy` (and, less sharply, `g11-u1-l2-recorded-uses` and `g11-u4-l3-who-decides`) hands each pair the Apothecary entry for a plant the same students found and identified on their own school site. Apothecary entries carry a "preparations" section: 875 of the 1,037 entries in `data/apothecary.built.json` give a preparation and 451 give an amount (the goldenseal entry the lesson uses as its example reads "about 3 g per day"). Identity, location, preparation, amount and a grade such as "strong" on one sheet is closer to self-medication than "history and evidence". The fix is small: print or show the entry without the preparations section and copy no amounts. The `evidence-review` method now says so; the three lessons need the edits listed below.
2. **94 lessons need at least one added caution** (163 sentences in all), and 5 more need a wording change only. One is serious (above), 21 are moderate and 77 minor. Most are gaps that open up because the lesson page shows only the cautions of the lesson's *main* method.
3. **The privacy paragraph on the safety page leaves to the school a decision that the law also puts on the site.** See "Open questions".

## Method

Each body named in the brief was looked up by web search and its own page or document was opened and read; where a document could not be opened it is listed under "Not read" and is not cited anywhere. PDFs were read from the downloaded file. Every method in `methods.json` was then checked against that guidance for minimum age, kit, procedure and cautions, and the file was edited. Every lesson was read in full (minutes, setting, materials, preparation, steps, extension, adaptation, record and cautions) against the same guidance, taking into account that the lesson page shows the lesson's own cautions together with those of its main method (`src/app/[lang]/school/lesson/[slug]/page.tsx`). Lesson durations and step lengths were computed from the grade files. The privacy statements on the safety page were compared with the data model (`supabase/004_school.sql`) and the site's privacy page. No grade file and no source file was edited.

A caution is proposed only where pupils actually do the thing in the lesson and neither the lesson nor its main method already covers it. Where a proposed sentence rests on this reviewer's judgement and not on a document that was opened, the note says so.

## What the guidance says

### School science and fieldwork

| Body | What it says | Read at |
| --- | --- | --- |
| CLEAPSS, Student Safety Sheet 75, Fieldwork (2022) | Broken glass and animal faeces are always possible, even on a familiar site. Names toxocariasis from soil, Weil's disease from water and Lyme disease from ticks. Controls: cover legs and arms where there are ticks; hats and sun cream; gloves for irritant plants and pesticide-treated seed; avoid water with blue-green algae; waterproof dressings on cuts near water; never taste a plant unless it is definitely known to be safe; approach vertebrates with caution; hand washing before eating, with gel only where there is no soap and water; a first-aid kit, a trained person and a working emergency contact. | https://science.cleapss.org.uk/Resource/SSS075-Fieldwork.pdf |
| Association for Science Education, "Safety and the school pond" (School Science Review 1987, checked by the ASE Health and Safety Group in March 2016) | A school pond should be mostly a flat shelf about 25 cm deep, in view of the building, with a clear edge to stand on and a barrier that keeps infants from straying in. Be aware of Weil's disease and cryptosporidiosis; cover cuts and wash hands afterwards. | https://www.ase.org.uk/sites/default/files/pdfs_0/pdfs/Safety%20and%20the%20school%20pond.pdf |
| Health and Safety Executive, school trips | Asks for a proportionate approach: the focus should be on how the real risks are managed and not on paperwork. Gives no ratios. | https://www.hse.gov.uk/education/school-trips.htm |
| Department for Education, Health and safety on educational visits | Routine visits carry an everyday level of risk and need no fresh assessment; others need a risk assessment and the head's informed approval. Parents are told and may withdraw a child. Points to the Outdoor Education Advisers' Panel. | https://www.gov.uk/government/publications/health-and-safety-on-educational-visits/health-and-safety-on-educational-visits |
| Outdoor Education Advisers' Panel (OEAP) National Guidance 4.3b, Ratios and effective supervision | "It is not possible to set down definitive staff/participant ratios for a particular age group or activity"; ratios come from risk assessment. A lone leader's group must be able to cope if the leader is taken ill. | https://oeapng.info/download/1142/ |
| OEAP 4.2a, Group management and supervision | Defines direct, indirect and remote supervision. Head counts at water, roads and whenever groups split. For remote supervision: participants trained and judged competent, a known place with out-of-bounds areas, parents aware, clear communication, set check-in times whose breach triggers a procedure, a defined end. Groups of at least three are sensible for younger children. | https://oeapng.info/download/1138/ |
| OEAP 4.2d, Indirect supervision of younger children | Indirect supervision inside clear boundaries is appropriate for young children; hazards beyond their competence, such as water, need direct supervision. | https://oeapng.info/download/8155/ |
| OEAP 7.1h Field studies; 7.2i Group safety at water margins | Pre-visit the site. Look for warning notices, cloudiness, froth, sewage debris and dead fish. Avoid water with an algal bloom, which cannot be judged by eye. Cover cuts; make participants and parents aware of Weil's disease. Plan how anyone who falls in would be reached. Rivers rise after rain; shores need tide times. | https://oeapng.info/download/1216/ and https://oeapng.info/download/1280/ |
| OEAP 7.1u Woodland activities; 7.2e Bites and stings; 7.2j Weather; 7.1i Visiting the countryside | Check a site for glass, needles, faeces, poisonous fungi and plants, and dangerous overhanging or dead branches; leave woodland in strong wind. Clean wounds and seek advice where tetanus cover is in doubt. Ticks: check after activities and remove promptly. Sun: clothing, hats, SPF 30+, shade and water. Wild birds, nests and eggs are protected by law; people spread invasive species and diseases on footwear. | https://oeapng.info/download/9411/ , https://oeapng.info/download/1166/ , https://oeapng.info/download/3686/ , https://oeapng.info/download/14861/ |
| Council for Learning Outside the Classroom | The page read describes the LOtC Quality Badge as recognising "quality learning and effective risk management"; it carries no hazard guidance of its own. | https://www.lotc.org.uk/ |
| National Science Teaching Association (US), position statement on Safety and School Science Instruction (adopted 2015, revised April 2024) | Teachers owe a duty of care, assess the hazards of each activity and drop one that cannot be made safe, and visit a field site beforehand. "Classes containing more than 24 students engaged in science activities cannot safely be supervised by one teacher." | https://www.nsta.org/nstas-official-positions/safety-and-school-science-instruction |
| NSTA safety blog, K. Roy, Planning for safer outdoor instructional space activities (2026; the author's view, not NSTA policy) | Site-specific risk assessment; medical needs and allergies; closed shoes, long trousers and sleeves; sunscreen and repellent; a whistle, a meeting point and check-in times; adults at the front, middle and rear. | https://www.nsta.org/blog/planning-safer-outdoor-instructional-space-activities |
| Field Studies Council, Outdoor diseases (May 2025) | Hygiene, covered cuts and control of eating and drinking are the main controls. A flu-like illness within four weeks of fieldwork should be reported to a doctor with a mention of leptospirosis or of tick bites. Hand gel is "not a substitute for thorough hand washing". | https://www.field-studies-council.org/wp-content/uploads/2025/05/OCoP-L6.1-App2.1-FSC-Customer-Information-v3-May-2025.pdf |
| UK Health Security Agency, health protection in education settings | Hands are washed after contact with animals, soil, fences and tools and before eating; gel is not a substitute. All animal droppings are to be treated as infectious. Outdoor settings with no running water need mobile hand-washing. A doctor treating a child who has done water activities should be told. | https://www.gov.uk/government/publications/health-protection-in-schools-and-other-childcare-facilities/specific-educational-settings-and-populations-additional-health-protection-considerations |
| Royal Society for the Prevention of Accidents, pond safety | Ponds are involved in about a quarter of child drownings at home; supervise closely, and fence or cover. | https://www.rospa.com/water-safety/pond-safety |

### Specific hazards

| Hazard | What the source says | Read at |
| --- | --- | --- |
| Leptospirosis (Weil's disease) | Spread in the urine of infected animals; caught when soil or fresh water gets into the mouth, eyes or a cut. Cover cuts with waterproof plasters, wash hands, do not touch dead animals with bare hands. | https://www.nhs.uk/conditions/leptospirosis/ |
| Blue-green algae | Water may look green, blue-green or greenish-brown with a scum like paint or mousse. It causes rashes on contact and illness if swallowed and can kill animals. A toxic bloom cannot be told by eye: keep children away. | https://www.gov.uk/government/publications/algal-blooms-advice-for-the-public-and-landowners/algal-blooms-advice-for-the-public-and-landowners and https://www.cdc.gov/harmful-algal-blooms/prevention/index.html |
| Hand hygiene | Wash after touching an animal, animal feed or waste, and before eating. Sanitiser may not work on visibly dirty hands and does not deal with Cryptosporidium or norovirus. | https://www.cdc.gov/clean-hands/about/index.html and https://www.cdc.gov/clean-hands/about/hand-sanitizer.html |
| Toxocariasis | From dog and cat faeces in soil; severe cases are mostly young children who play in or eat contaminated dirt. | https://www.cdc.gov/toxocariasis/about/index.html |
| Tetanus | Soil or manure in a wound. Get advice the same day if the person is not fully vaccinated or dirt cannot be cleaned out. | https://www.nhs.uk/conditions/tetanus/ |
| Ticks and Lyme disease | Ticks live in grass, brush, woods and leaf litter. Cover skin, tuck trousers into socks, keep to paths, check body and clothes afterwards. Remove with fine tweezers or a tick tool, close to the skin, pulling slowly. A rash can appear up to three months later. | https://www.cdc.gov/ticks/prevention/index.html and https://www.nhs.uk/conditions/lyme-disease/ |
| Sun and heat | Protection is needed from a UV index of 3; shade and clothing come before sunscreen; children are particularly vulnerable. In the UK, shade from 11am to 3pm, March to October. No vigorous activity on very hot days; shade, wide-brimmed hats, water. | https://www.who.int/news-room/fact-sheets/detail/ultraviolet-radiation , https://www.nhs.uk/live-well/seasonal-health/sunscreen-and-sun-safety/ , https://www.gov.uk/guidance/looking-after-children-and-those-in-early-years-settings-before-and-during-hot-weather-teachers-and-other-educational-professionals |
| Stings and anaphylaxis | Swollen lips, mouth or throat, struggling to breathe, faintness: call the emergency number. Reactions come on within minutes and need adrenaline straight away. | https://www.nhs.uk/conditions/insect-bites-and-stings/ and https://www.anaphylaxis.org.uk/fact-sheet/insect-sting-allergy-the-facts/ |
| Venomous snakes | Agricultural workers and children are the most affected, and children suffer more severe effects; people should know which venomous snakes live in their area. | https://www.who.int/news-room/fact-sheets/detail/snakebite-envenoming |
| Giant hogweed, poison ivy | Hogweed sap makes skin very sensitive to sunlight, with blistering and scarring; it favours river banks. Wash at once, keep out of sunlight, seek advice. Urushiol from poison ivy stays active on tools and clothes for years. | https://www.rhs.org.uk/weeds/giant-hogweed , https://www.woodlandtrust.org.uk/blog/2019/06/giant-hogweed-facts , https://www.cdc.gov/niosh/outdoor-workers/about/poisonous-plants.html |
| Fungi | British Mycological Society (UK Fungus Day): poisonous fungi harm only if eaten; wash hands after handling anything in nature. The curriculum's rule (look and photograph) is stricter than this, which is reasonable for young children. | https://www.ukfungusday.co.uk/top5questions |
| Bird and bat droppings | Histoplasmosis is caught by breathing spores from disturbed soil with bird or bat droppings; psittacosis from dust of dried bird droppings. Do not disturb them. | https://www.cdc.gov/histoplasmosis/causes/index.html , https://www.cdc.gov/histoplasmosis/prevention/index.html , https://www.cdc.gov/psittacosis/about/index.html |
| Bats and wild mammals | Avoid touching bats; wash any bite or scratch and get medical help right away. | https://www.cdc.gov/rabies/prevention/bats.html |
| Amphibians and reptiles | Healthy animals carry Salmonella; children under 5 should not handle them. Chytrid fungus and ranavirus are the diseases of concern for wild amphibians. | https://www.cdc.gov/healthy-pets/about/reptiles-and-amphibians.html and https://www.arc-trust.org/amphibian-disease-precautions |
| Dead birds and feathers | "Do not touch dead wild birds." Where bird flu is present, do not touch droppings, feathers or nests. | https://www.gov.uk/guidance/report-dead-wild-birds and https://www.nhs.uk/conditions/bird-flu/ |
| Owl pellets | Two elementary-school Salmonella outbreaks (40 cases) followed pellet dissection; pellets came from one captive owl and were dissected on a cafeteria table. No lesson in this curriculum uses owl pellets. | https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=EXT_ID:16011429&resultType=core&format=json (Smith et al., Vector Borne and Zoonotic Diseases 2005) |
| The Sun and optics | Never look at the Sun through binoculars, a telescope or a camera lens without a proper solar filter. | https://science.nasa.gov/eclipses/safety/ |
| Lone working | "There will always be greater risks for lone workers without direct supervision or anyone to help them if things go wrong." | https://www.hse.gov.uk/lone-working/employer/index.htm |

### Safeguarding and children's data

| Topic | What the source says | Read at |
| --- | --- | --- |
| Photographs of children | Images can identify and locate a child. Do not give names with images; remove location data; avoid logos and uniforms that show where a child is; use organisation-owned devices; under-16s need a parent's consent. | https://learning.nspcc.org.uk/research-resources/briefings/photography-sharing-images-guidance |
| Adults and ratios | Outside schools the NSPCC suggests at least one adult to six children aged 4 to 8, one to eight aged 9 to 12 and one to ten aged 13 to 18, with at least two adults; schools set their own by risk assessment; adults who are not vetted are not left alone with children. | https://learning.nspcc.org.uk/research-resources/briefings/recommended-adult-child-ratios-working-with-children |
| COPPA (United States) | Protects children under 13. Personal information includes a full name, a photograph or recording of the child, a persistent identifier and geolocation precise enough to give a street and town. A school may consent in place of parents only where the data is used for the school's benefit and no other commercial purpose, and the operator must give the school full notice of its practices. | https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions |
| GDPR Article 8 | Where consent is the basis, a child can consent alone from 16; member states may lower this, but not below 13. No official table of the ages chosen by each member state could be opened, so none is given here. | https://gdpr-info.eu/art-8-gdpr/ |
| UK | Only children aged 13 and over may give their own consent to an online service; under that age a parent consents and the service makes reasonable efforts to check. | https://cy.ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/children-and-the-uk-gdpr/what-are-the-rules-about-an-iss-and-consent/ |
| UK Children's Code | Fifteen standards for online services likely to be used by under-18s, among them high privacy by default, data minimisation, no sharing without a compelling reason and geolocation off by default. It does not apply to schools themselves, but a provider of a service used in schools may be in scope. | https://cy.ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-a-code-of-practice-for-online-services/code-standards/ and https://cy.ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-code/ |

### Age-appropriateness

| Topic | What the source says | Read at |
| --- | --- | --- |
| Attention and length of activity | In an observational study of 52 classrooms from kindergarten to fourth grade, on-task behaviour fell as a single instructional activity lengthened from 10 to 30 minutes, and was lowest in whole-group formats. | https://learninganalytics.upenn.edu/ryanbaker/Godwin-LI.pdf (Godwin et al., Learning and Instruction 2016) |
| Independence | See OEAP 4.2a and 4.2d above: indirect supervision inside clear boundaries suits young children; remote supervision needs training, a known place, check-ins and informed parents. | https://oeapng.info/download/1138/ and https://oeapng.info/download/8155/ |

No authoritative body was found that publishes a recommended length in minutes for an outdoor lesson at a given age, and none sets a fixed supervision ratio for school-age pupils. The curriculum's bands are therefore judged against the one study above and against the framework's own figures.

### Not read

These were looked for and could not be opened, so nothing in this review rests on them: CLEAPSS Primary P242 "Teaching safely outdoors" and P064 "Pond dipping" (members only); ASE "Be Safe!" (a book for sale; only ASE's description of it was read, at https://ase.org.uk/node/9096); NSTA "Field Trip Safety" (the host could not be reached); RoSPA's pond-dipping page (not found); ARG UK Advice Note 4 on amphibian disease precautions (the PDF itself); the "Check, Clean, Dry" page of the GB Non-native Species Secretariat (refused); the ICO's main site (refused; its Welsh-language host serving the same English pages was read instead); PubMed (read through Europe PMC instead). A school with CLEAPSS or ASE membership should check the pond-dipping and outdoor-teaching cautions below against P064, P242 and "Be Safe!".

## Age-appropriateness of the lessons

| Grades | Framework band | Lesson lengths found | Longest single step |
| --- | --- | --- | --- |
| K | 15 to 30 minutes | 20 to 30 | 10 |
| 1 to 2 | 15 to 30 minutes | 30 to 35 (the 35-minute lessons are indoors or part indoors) | 11 |
| 3 to 5 | 30 to 45 minutes | 40 to 45 | 18 |
| 6 to 8 | 45 to 60 minutes | 45 to 60 | 25 |
| 9 to 10 | 60 to 90 minutes | 60 to 90 | 40 |
| 11 to 12 | sustained independent work | 75 to 90 | 45 |

Every lesson fits its band, and no step from Kindergarten to Grade 4 is longer than 15 minutes, which is consistent with the finding (made in those same grades) that attention to one activity falls off between 10 and 30 minutes. Two long steps in the upper years (40 minutes of kneeling in `g9-u2-l1`, 45 minutes of collecting in `g12-u2-l1`) should have a break written in. The `bioblitz` method is listed as 90 minutes from age 9; the method now says to run it in shorter blocks for pupils under about 11, and the Grade 5 bioblitz lesson is already a 45-minute session.

Independence is the one place where the upper years ask for more than the guidance supports without conditions: several Grade 9 to 12 lessons send groups "anywhere on the site" or fix sessions outside lesson time without saying who knows, how the teacher is reached or when to check in. The Grade 3 and Grade 5 routines also send two pupils or a team out each week to read the weather station or count birds; the place should be within an adult's sight.

## Changes made to `methods.json`

The JSON shape is unchanged and `node scripts/build-school.mjs` passes (13 grades, 156 lessons, 25 methods). No `from` age or `minutes` was changed: the minimum ages are at or above common practice (pond dipping from 7 with an adult at the water; quadrats from 9; transects from 11). The cautions rose from 24 entries to 97. "Judgement" marks a sentence that rests on this reviewer's judgement because no opened source states it.

| Method | Change | Source |
| --- | --- | --- |
| senses-walk | Added: know hay fever, asthma and plant allergies before anyone smells a plant; eyes closed only when stopped and away from roads, water and steps; wash hands with soap and water and before eating. | CLEAPSS SSS075 (hay fever, hand washing); UKHSA |
| notice-wonder | Added: outdoor objects are checked by the adult and hands washed after handling them. | UKHSA |
| sit-spot | Added: check overhead and keep out from under trees in wind; tick precautions; shade in strong sun and a shorter sit in cold or wet. | OEAP 7.1u; CDC ticks; UKHSA hot weather |
| sound-map | Added: sit within the adult's sight and check the ground; tick precaution. | CLEAPSS SSS075; CDC ticks |
| found-object-sort | Feathers removed from the kit. Added: the adult checks the area and each handful; feathers, bones and dead animals are not picked up; nothing in mouths; hand washing strengthened. | gov.uk dead wild birds; NHS bird flu; NHS leptospirosis; CLEAPSS SSS075 |
| journal-page | Added: wash hands if the subject was touched; younger pupils stay inside agreed edges and in sight. | UKHSA; OEAP 4.2d |
| phenology-check | Added: overhead and wind check under the tree; a pond or stream is watched from back from the edge under the school's water rules; no pupils in the photograph. | OEAP 7.1u; OEAP 7.2i; NSPCC |
| weather-log | Added: never look at the Sun; spirit or digital thermometer and a plastic jar. | NASA (Sun); thermometer and jar are judgement |
| tally-count | Added: count from a fixed spot inside the edges, back from roads and water. | OEAP 4.2a |
| bird-count | Added: never point binoculars at the Sun; a counting point away from roads and water; watch nests from a distance and withdraw if a bird is alarmed. | NASA; OEAP 7.1i (nests protected) |
| minibeast-search | Step 1 reworded so the log opens away from the lifter and the adult lifts for the youngest. Added: where venomous animals live only the adult turns cover; no hands into holes; vertebrates found under cover are not touched and the cover is laid beside them; sting allergy and emergency medicine; cover cuts, soap and water, gel is not enough; tick precautions; fungi, droppings and dead animals left alone. | WHO snakebite; CLEAPSS SSS075; CDC reptiles and amphibians; NHS stings and Anaphylaxis UK; UKHSA and CDC hand sanitiser; CDC ticks; NHS leptospirosis. The wording of step 1 is judgement. |
| pond-dip | Step 2 now has pupils kneeling on the bank; step 4 adds rinsing and drying kit. Added: no dipping where there is scum, a bad smell, dead fish or sewage; kneel and never lean, nobody enters the water unless the risk assessment covers wading; a way to reach anyone who slips in, and head counts; wet hands away from the face; fish, tadpoles, newts, frogs and spawn tipped straight back; giant hogweed and other burning plants on the bank; tell families and mention a flu-like illness to a doctor; clean and dry kit between waters and move nothing between ponds. | gov.uk algal blooms and CDC; OEAP 7.2i; ASE school pond; NHS leptospirosis; CDC reptiles and amphibians; RHS and Woodland Trust; FSC outdoor diseases; OEAP 7.1i (biosecurity) |
| tree-study | Added: keep out from under trees in wind and re-check after storms; walk backwards only on clear ground with a partner watching and never towards a road, water or a drop; carry the stick point down; nests and holes left alone; wash hands. | OEAP 7.1u; OEAP 7.1i; UKHSA. The walking-backwards and stick sentences are judgement. |
| quadrat | Added: tick precautions; name plants by looking, do not pull them up or handle unknown plants; cover cuts and wash hands; short spells with hats, water and shade in hot sun. | CDC ticks; CLEAPSS SSS075; NHS tetanus; UKHSA hot weather |
| transect | The summary invites a line "from bank to water", so added: a line that runs to water stops at the bank and needs the water risk assessment. Also: ground check before kneeling; tick precautions; no tape across a path in use; cover cuts and wash hands. | OEAP 7.2i; CLEAPSS SSS075; CDC ticks; NHS tetanus |
| photo-id | Added: check the background for faces, name badges, house fronts and number plates; switch off or strip location tagging; school devices unless policy allows otherwise; use the zoom, not a close approach. | NSPCC photography; CLEAPSS SSS075 (approach vertebrates with caution) |
| key | Added: fallen leaves, empty shells or photographs; live minibeasts in a pot for minutes and returned; wash hands. | SCHEMA rule; UKHSA |
| habitat-map | Added: walk the boundary on the inside, together, and map roads, car parks and water from a distance. | OEAP 4.2a |
| fair-test | Added: no pesticide-treated seed; no seed or bean in a mouth; cover cuts and wash hands after soil or compost. | CLEAPSS SSS075; NHS tetanus; UKHSA |
| bioblitz | Record changed from "who found each" to "which team found each". Added: count teams out and in, keep roads, car parks and water outside the zones; shorter blocks for under-11s; fungi photographed and not picked; records name teams, not children; everyone washes hands at the end. | NSPCC photography; OEAP 4.2a; Godwin et al.; UK Fungus Day; UKHSA |
| data-study | Added: no account needed and no personal details entered on any site. | FTC COPPA FAQ; GDPR Article 8 |
| source-reading | Added: a pupil who asks whether a remedy works is pointed to a doctor or pharmacist. | Judgement, in line with the SCHEMA rule |
| evidence-review | Added: show or print the entry without its preparation and amount lines; pupils do not use their own or their family's medicines or conditions as the example; health questions go to a doctor, pharmacist or school nurse. | ICO Children's Code (data minimisation; health is sensitive data); the rest is judgement in line with the SCHEMA rule |
| simulation | Added: outdoors, check the ground for holes and stop for water and shade in heat. | CLEAPSS SSS075; UKHSA hot weather |
| species-account | No change. | |

One thing in `methods.json` was left alone but should be looked at: the `habitat-map` library link describes the journal map as "Pins for the class's recorded finds", while the safety page says class records carry no coordinates. Both cannot be true of the same records.

## Lesson-level proposals

These are in `safety.json` under `lessons`, in curriculum order. 99 of the 156 lessons have an entry: 94 need one or more added cautions (163 sentences in all) and 5 need a change of wording only. Severity: 1 serious, 21 moderate, 77 minor. The grade files were not edited.

Why cautions were added (a lesson can have more than one reason):

| Reason | Lessons |
| --- | --- |
| ground not checked before kneeling or sitting | 20 |
| no hand washing after handling soil, litter, water or finds | 17 |
| a photograph or record that could show, name or locate a pupil | 15 |
| work under trees with no overhead or wind check | 15 |
| vertebrates under cover, stinging or biting animals, or hands under logs | 14 |
| other (dust, straws, blindfolds, thunder, netting left out) | 14 |
| long still or kneeling work in the open with no word on sun or heat | 13 |
| sting, food or mould allergy not checked | 12 |
| long grass or leaf litter with no tick precaution | 9 |
| groups out of sight, or work outside lesson time, without conditions | 8 |
| tools, canes, pegs or glass | 7 |
| soil or compost handled with cuts uncovered | 7 |
| binoculars or sky-watching with no warning about the Sun | 7 |
| more independence than the age supports | 6 |
| a step at odds with the SCHEMA rules | 5 |
| roads, paths in use or car parks | 4 |
| Grade 11: nearer to self-medication than history and evidence | 4 |
| water, drains or a container pond | 3 |
| work at home or out of hours | 2 |
| gutter debris or dead material | 1 |
| a step too long without a break | 1 |

The commonest single cause is structural. The lesson page shows the cautions of the lesson's main method only, so a lesson whose main method is `key`, `journal-page`, `data-study`, `tally-count` or `simulation` but which also has pupils turning logs, kneeling in long grass or laying quadrats shows none of the cautions written for those activities. The notes trace the gap to this in 24 lessons. Applying `add_safety` fixes each one; letting a lesson name a second method whose cautions are also shown would fix the cause.

In the notes, "reviewer's judgement" marks a caution that no opened source states. `add_safety` sentences are to be appended to the lesson's `safety` list; `note` is for the editor of the grade file and is not machine-applicable.

### Kindergarten

**`gk-u1-l2-colours-and-textures`** (Colours, shapes and textures; main method `found-object-sort`; minor)

- Add: A basket left out for free sorting holds only finds the adult has checked, with no berries or small seeds, and hands are washed after using it.
- Note: Applies to EXTEND ("Leave a sorting tray and a basket of fallen finds on a table for a week"): five-year-olds will handle it unsupervised, so the contents need checking and the hand-washing rule needs to follow it indoors.
- Source: https://www.gov.uk/government/publications/health-protection-in-schools-and-other-childcare-facilities/specific-educational-settings-and-populations-additional-health-protection-considerations

**`gk-u1-l3-sitting-place`** (My sitting place; main method `sit-spot`; minor)

- Note: Step 5 and RECORD say "Draw a quick plan showing whose place is where" / "a plan of who sits where". This names each child against the spot where they sit alone every week. Change to: "Draw a quick plan of the places, marked with first names or initials only, on paper kept by the teacher; do not photograph or upload it."
- Source: https://learning.nspcc.org.uk/research-resources/briefings/photography-sharing-images-guidance

**`gk-u2-l1-weather-watchers`** (Weather watchers; main method `weather-log`; minor)

- Add: Ribbon sticks are short and blunt, held at arm's length and kept away from faces.
- Note: MATERIALS give every pair "A ribbon or strip of light cloth on a stick"; a ribbon tied to a wrist or held in the hand would do the same job with no stick.
- Source: https://science.cleapss.org.uk/Resource/SSS075-Fieldwork.pdf

**`gk-u2-l2-warm-and-cool`** (Warm places, cool places; main method `senses-walk`; minor)

- Note: PREP says "walk the grounds late in the morning" and the lesson needs full sun; sun guidance asks for shade around the middle of the day in summer. Change to "mid-morning" and add to PREP: "In summer run it before the hottest part of the day; surfaces in sun and shade already differ by then." The lesson's own sun-policy line otherwise covers hats and shade.
- Source: https://www.gov.uk/guidance/looking-after-children-and-those-in-early-years-settings-before-and-during-hot-weather-teachers-and-other-educational-professionals

**`gk-u3-l1-alive-or-not`** (Living, once living, never living; main method `found-object-sort`; minor)

- Add: Soil for the sort is taken by the adult from a spot checked for animal mess, not scooped up by children.
- Add: Cover cuts and grazes before handling soil, and wash hands with soap and water afterwards.
- Note: Step 4 sorts "a shell" and "a handful of soil" but the lesson's safety line says "Feathers, shells and fungi are looked at where they lie". Make them agree: change the safety line to "Feathers and fungi are looked at where they lie; empty shells may be collected once the adult has checked them."
- Source: https://www.cdc.gov/toxocariasis/about/index.html

**`gk-u3-l3-who-did-this`** (Who did this?; main method `notice-wonder`; minor)

- Add: The adult checks any hole in soil or wood for wasps, bees and ants before the hunt, and pupils keep a step back from every hole.
- Add: Know which pupils have a sting allergy, and have their emergency medicine and a first aider on the spot.
- Add: Photographs show plants, animals and fungi only, with no pupils, name labels or house fronts in the frame.
- Note: PREP lists "droppings under a perch" and step 3 says "Gather at three or four of the best signs": do not gather the class directly under a roost or ledge with heavy droppings; view from a few steps away.
- Source: https://www.nhs.uk/conditions/insect-bites-and-stings/

**`gk-u4-l1-what-animals-need`** (What animals need; main method `sit-spot`; minor)

- Add: A water dish put out for wildlife is emptied, scrubbed and refilled by the adult every day or two, with hands washed afterwards.
- Note: Applies to EXTEND ("Put out a shallow dish of water with a stone in it"): standing water collects bird droppings and, in warm places, mosquito larvae.
- Source: https://www.gov.uk/government/publications/health-protection-in-schools-and-other-childcare-facilities/specific-educational-settings-and-populations-additional-health-protection-considerations

**`gk-u4-l3-place-with-everything`** (A place with everything; main method `senses-walk`; minor)

- Add: Check the ground for sharp objects, stinging plants and animal mess before kneeling or sitting.
- Add: Cover cuts and grazes before handling soil, and wash hands with soap and water afterwards.
- Add: Photographs show plants, animals and fungi only, with no pupils, name labels or house fronts in the frame.
- Note: MATERIALS include "soil gathered by the class": have the adult supply the soil from a checked spot or a bag of compost, as in gk-u3-l1.
- Source: https://www.cdc.gov/toxocariasis/about/index.html

### Grade 1

**`g1-u1-l2-roots-stems-leaves`** (Roots, stems and leaves; main method `notice-wonder`; minor)

- Add: Check the ground for sharp objects, stinging plants and animal mess before kneeling or sitting.
- Source: https://science.cleapss.org.uk/Resource/SSS075-Fieldwork.pdf

**`g1-u2-l2-beaks-and-feet`** (Beaks, feet and wings; main method `tally-count`; minor)

- Add: Check the ground for sharp objects, stinging plants and animal mess before kneeling or sitting.
- Add: Wash hands with soap and water afterwards, and always before eating or drinking.
- Note: Step 4 has pupils "pick up scraps of paper from the ground" with finger and thumb: scatter the scraps on a mat, tray or checked paving, and count them back in so none is left as litter.
- Source: https://science.cleapss.org.uk/Resource/SSS075-Fieldwork.pdf

**`g1-u4-l2-early-and-late`** (Early and late; main method `sit-spot`; minor)

- Add: Droppings, slime trails, webs and resting moths are looked at and not touched.
- Source: https://www.gov.uk/government/publications/health-protection-in-schools-and-other-childcare-facilities/specific-educational-settings-and-populations-additional-health-protection-considerations

### Grade 2

**`g2-u1-l2-plants-in-hoops`** (Counting plants in a hoop; main method `tally-count`; moderate)

- Add: Where ticks occur, cover legs for work in long grass or leaf litter, and check skin and clothes afterwards.
- Note: PREP offers "mown and unmown grass" as the two places, and pupils kneel in both; the main method (tally-count) carries no tick caution.
- Source: https://www.cdc.gov/ticks/prevention/index.html

**`g2-u1-l3-birds-by-place`** (Who uses which place?; main method `tally-count`; minor)

- Add: Check the ground for sharp objects, stinging plants and animal mess before kneeling or sitting.
- Source: https://science.cleapss.org.uk/Resource/SSS075-Fieldwork.pdf

**`g2-u2-l1-where-plants-grow`** (Where plants grow by themselves; main method `notice-wonder`; minor)

- Add: Check overhead for dead branches before working under trees, and stay out from under them in a strong wind.
- Source: https://oeapng.info/download/9411/

**`g2-u2-l3-what-plants-told-us`** (What the plants told us; main method `journal-page`; moderate)

- Add: Frogs, toads, newts, lizards, snakes, birds and mammals are watched, not touched.
- Note: A board left on grass for a week is a standard refuge for amphibians, reptiles and small mammals as well as invertebrates. The lesson's line covers animals that sting or bite; add to step 4 after "the adult lifts the cover": "If an animal is sheltering there, pupils look from a step back and the cover is laid down beside it, not on it."
- Source: https://www.cdc.gov/healthy-pets/about/reptiles-and-amphibians.html

**`g2-u3-l1-seed-hunt`** (Seed hunt; main method `found-object-sort`; moderate)

- Add: Pupils do not collect from gutters or drains; the adult gathers from those with gloves, or leaves them.
- Add: Check overhead for dead branches before working under trees, and stay out from under them in a strong wind.
- Note: PREP names "in gutters and corners" and ADAPT says "City streets and yards collect seeds in gutters": gutter debris can carry rat urine, glass and needles. Reword PREP to "under trees, along fences and in dry corners" and ADAPT to "The adult can gather seeds from gutters and street corners beforehand, wearing gloves." If the EXTEND tray of compost is used, hands are washed after handling it.
- Source: https://science.cleapss.org.uk/Resource/SSS075-Fieldwork.pdf

**`g2-u3-l3-carried-by-animals`** (Carried by animals; main method `simulation`; minor)

- Add: Counters are hidden on open ground only, not under logs or stones, in holes or in long vegetation.
- Add: Carry the stick pointing down and keep it away from faces.
- Note: Step 3 says the group has two minutes "to hide them one at a time around the marked area"; add "on open ground or under cones" so that hands do not go under cover or into the long grass the lesson otherwise keeps pupils out of.
- Source: https://science.cleapss.org.uk/Resource/SSS075-Fieldwork.pdf

**`g2-u4-l2-flower-watch`** (Flower watch; main method `tally-count`; minor)

- Add: Check the ground for sharp objects, stinging plants and animal mess before kneeling or sitting.
- Add: In hot sun work in short spells, with hats, water and shade.
- Note: The lesson asks for "a warm, dry day" and about sixteen minutes of still sitting beside flowers; choose patches with shade to sit in where possible.
- Source: https://www.gov.uk/guidance/looking-after-children-and-those-in-early-years-settings-before-and-during-hot-weather-teachers-and-other-educational-professionals

**`g2-u4-l3-be-a-pollinator`** (Be a pollinator; main method `simulation`; minor)

- Add: Know which pupils have a sting allergy, and have their emergency medicine and a first aider on the spot.
- Add: Chalk dust and powder paint are used a pinch at a time, outdoors or dampened, and pupils with asthma keep back from the dust.
- Source: https://www.nhs.uk/conditions/insect-bites-and-stings/

### Grade 3

**`g3-u1-l1-first-journal-page`** (The first journal page; main method `journal-page`; minor)

- Add: Check the ground for sharp objects, stinging plants and animal mess before kneeling or sitting.
- Source: https://science.cleapss.org.uk/Resource/SSS075-Fieldwork.pdf

**`g3-u1-l2-bean-diary`** (A bean diary; main method `phenology-check`; minor)

- Add: Photographs show plants, animals and fungi only, with no pupils, name labels or house fronts in the frame.
- Note: The Sow step says "They label both with names and today's date" and the record is "one cup photographed from the same place on each measuring day", so pupils' names end up in the journal photograph. Change to "They label both with their table name or initials and today's date".
- Source: https://learning.nspcc.org.uk/research-resources/briefings/photography-sharing-images-guidance

**`g3-u2-l1-seeds-one-parent`** (Seeds from one parent; main method `found-object-sort`; minor)

- Add: Check overhead for dead branches before working under trees, and stay out from under them in a strong wind.
- Source: https://oeapng.info/download/9411/

**`g3-u2-l2-same-seeds`** (Same seeds, different lives; main method `fair-test`; minor)

- Add: Check the ground for sharp objects, stinging plants and animal mess before kneeling or sitting.
- Source: https://science.cleapss.org.uk/Resource/SSS075-Fieldwork.pdf

**`g3-u3-l1-reading-weather-log`** (What our weather log says; main method `weather-log`; minor)

- Add: The weather station is placed where an adult can see the pupils who read it, away from roads and water.
- Note: This lesson is where the Grade 3 routine starts ("Two pupils read the thermometer, sky, wind and rain gauge at the same place and time each week"): two eight-year-olds go out each week, so the place must be within an adult's sight. Materials say "A rain gauge made from a straight-sided jar"; change to "a straight-sided clear plastic jar" to match the method.
- Source: https://oeapng.info/download/8155/

**`g3-u3-l2-season-watch`** (The season watch begins; main method `phenology-check`; minor)

- Add: Check the ground for sharp objects, stinging plants and animal mess before kneeling or sitting.
- Note: Pupils tag plants with string and kneel to draw "a hand's width of the patch"; the teacher should also check the chosen plants for thorns and irritant sap before pupils tag them.
- Source: https://science.cleapss.org.uk/Resource/SSS075-Fieldwork.pdf

**`g3-u4-l1-flock-or-alone`** (Flock, pair or alone; main method `bird-count`; minor)

- Add: Never look at the Sun when watching the sky, with or without sunglasses.
- Note: The count point is chosen for "a wide view of sky" and pupils record birds flying over, so the caution is needed with or without binoculars.
- Source: https://science.nasa.gov/eclipses/safety/

### Grade 4

**`g4-u1-l1-root-to-tip`** (A whole plant, root to tip; main method `journal-page`; minor)

- Add: Check the ground for sharp objects, stinging plants and animal mess before kneeling or sitting.
- Source: https://science.cleapss.org.uk/Resource/SSS075-Fieldwork.pdf

**`g4-u1-l3-inside-a-stem`** (Inside a stem; main method `fair-test`; minor)

- Add: Check the class allergy list before bringing in celery or any other food plant.
- Add: Wash hands with soap and water afterwards, and always before eating or drinking.
- Note: Reviewer's judgement on the allergy line: celery is a recognised food allergen and the Grade 3 seed lesson already carries the same kind of check; none of the sources opened states it, so the source given is the general hand-hygiene guidance. Materials offer "white cut flowers from a shop": shop flowers are not sold as food and may carry pesticide residue, so prefer "any soft leafy stalk sold as food" and keep cut flowers as a teacher demonstration.
- Source: https://www.gov.uk/government/publications/health-protection-in-schools-and-other-childcare-facilities/specific-educational-settings-and-populations-additional-health-protection-considerations

**`g4-u2-l1-beaks-and-feet`** (Beaks, feet and what birds do with them; main method `bird-count`; minor)

- Add: Pupils follow the bird with their eyes from the count point and do not walk after it.
- Note: The step "Each pair follows one bird for as long as it stays in view" can be read as walking after the bird, which takes pairs out of the agreed area with their eyes off the ground. Change to "Each pair watches one bird from the count point for as long as it stays in view".
- Source: https://oeapng.info/download/1138/

**`g4-u2-l2-minibeast-key`** (Six legs, eight legs, many legs; main method `key`; moderate)

- Add: Where venomous snakes, spiders, scorpions or centipedes live, only the adult turns logs and stones, with a stick or gloved hands.
- Add: Frogs, toads, newts, lizards, snakes, birds and mammals are watched, not touched.
- Add: Know which pupils have a sting allergy, and have their emergency medicine and a first aider on the spot.
- Add: Where ticks occur, cover legs for work in long grass or leaf litter, and check skin and clothes afterwards.
- Add: Check the ground for sharp objects, stinging plants and animal mess before kneeling or sitting.
- Note: The lesson is a full minibeast search under logs and in dead leaves, but its main method is `key`, so the page shows none of the minibeast-search cautions. Either add the sentences above or show the minibeast-search method's cautions on this lesson as well.
- Source: https://science.cleapss.org.uk/Resource/SSS075-Fieldwork.pdf

**`g4-u2-l3-beak-tool-test`** (Which beak for which food; main method `simulation`; moderate)

- Add: Straws are used as droppers with a finger over the top and are never put to the mouth.
- Add: Wash hands with soap and water afterwards, and always before eating or drinking.
- Note: Materials list "pipettes or straws" as beaks for "coloured water in narrow bottles": without an instruction, pupils will suck the water up. Say in the Round one step that the straw is dipped and closed with a finger. The "tray of soil" should be bagged compost or soil checked for glass, as in g4-u4-l2.
- Source: https://www.gov.uk/government/publications/health-protection-in-schools-and-other-childcare-facilities/specific-educational-settings-and-populations-additional-health-protection-considerations

**`g4-u3-l1-sound-map`** (A map made with ears; main method `sound-map`; minor)

- Add: In hot sun work in short spells, with hats, water and shade.
- Note: The whole 40 minutes is spent sitting still in the open and the lesson has no caution of its own.
- Source: https://www.gov.uk/guidance/looking-after-children-and-those-in-early-years-settings-before-and-during-hot-weather-teachers-and-other-educational-professionals

**`g4-u3-l3-alert-then-away`** (Alert, then away; main method `sit-spot`; minor)

- Add: A pupil may close their eyes instead of wearing the blindfold, and each guard has a clean one.
- Note: Reviewer's judgement: one blindfold is passed between three guards ("A blindfold and a bunch of keys"; "Play three rounds"), which shares anything on the skin or around the eyes, and some pupils will not want to be blindfolded. The source is the general infection-control guidance, which does not mention blindfolds.
- Source: https://www.gov.uk/government/publications/health-protection-in-schools-and-other-childcare-facilities/specific-educational-settings-and-populations-additional-health-protection-considerations

**`g4-u4-l1-wear-and-tear`** (Wear and tear: a map of change; main method `habitat-map`; minor)

- Add: Agree the edges and a recall signal before pairs spread out, and keep every pair in an adult's sight.
- Add: Silt, puddles and drain water are measured with a ruler and not touched.
- Add: Wash hands with soap and water afterwards, and always before eating or drinking.
- Note: Pairs "walk the site" for 15 minutes and measure "the spread of a patch of silt" beside drains; water and silt around drains can carry rat urine.
- Source: https://www.nhs.uk/conditions/leptospirosis/

**`g4-u4-l2-rain-on-a-slope`** (Rain on a slope; main method `fair-test`; minor)

- Add: Use plastic jars and jugs outdoors, not glass.
- Note: Materials say "three clear jars" for use on paving; g4-u4-l3 already says "Use plastic jars". Change to "three clear plastic jars".
- Source: https://science.cleapss.org.uk/Resource/SSS075-Fieldwork.pdf

**`g4-u4-l3-reading-the-layers`** (Reading the layers; main method `journal-page`; minor)

- Add: Cover cuts and grazes before handling soil, and wash hands with soap and water afterwards.
- Add: Check the ground for sharp objects, stinging plants and animal mess before kneeling or sitting.
- Note: Each group digs "a cup of soil from the agreed place"; the agreed place should not be ground used by dogs or cats.
- Source: https://www.nhs.uk/conditions/tetanus/

### Grade 5

**`g5-u1-l2-soil-that-stayed`** (The soil that stayed; main method `fair-test`; moderate)

- Add: Plants on walls, roofs and gutters are looked at from the ground; nobody climbs or reaches up for them.
- Add: Dried compost is dusty: spoon it gently in a well-aired place, and keep pupils with asthma back from the dust.
- Note: The first step sends pupils to find "plants in a gutter". The compost is deliberately "dried on a tray for a few days" and then poured and weighed by every group. The dust caution is the reviewer's judgement: the horticultural guidance on compost dust could not be opened, so the source given is the general fieldwork sheet (falls from a height).
- Source: https://science.cleapss.org.uk/Resource/SSS075-Fieldwork.pdf

**`g5-u1-l3-catching-sunlight`** (Catching sunlight; main method `quadrat`; minor)

- Add: Check overhead for dead branches before working under trees, and stay out from under them in a strong wind.
- Note: The shaded quadrats are placed on "the ground under a dense tree".
- Source: https://oeapng.info/download/9411/

**`g5-u3-l1-life-in-the-litter`** (Life in the litter; main method `minibeast-search`; minor)

- Add: Check overhead for dead branches before working under trees, and stay out from under them in a strong wind.
- Source: https://oeapng.info/download/9411/

**`g5-u3-l2-rot-test`** (The rot test; main method `fair-test`; moderate)

- Add: Tools are handed out and counted back in by the adult, carried point down, and used one pupil at a time.
- Add: Marker sticks are short and blunt or capped at the top, and are set where nobody runs.
- Add: Check the ground for sharp objects, stinging plants and animal mess before kneeling or sitting.
- Add: Dug-up bags are weighed outdoors or on a covered surface that is wiped afterwards, and pupils with asthma or a mould allergy stay back from them.
- Note: Bags are dug up and weighed every two weeks, so pupils handle rotting, mouldy material repeatedly; garden beds are also where cats foul. The mould line is the reviewer's judgement and repeats the wording the curriculum already uses in g5-u3-l1. The dry-jar step says "a clean jar indoors"; the materials rightly say plastic.
- Source: https://science.cleapss.org.uk/Resource/SSS075-Fieldwork.pdf

**`g5-u3-l3-round-and-round`** (Round and round; main method `photo-id`; minor)

- Add: Fungi and moulds are not sniffed, and pupils with asthma or a mould allergy stay back from mouldy material.
- Add: Check overhead for dead branches before working under trees, and stay out from under them in a strong wind.
- Note: The walk deliberately seeks out moulds on dead wood, stumps and dropped fruit; the first sentence brings this lesson into line with g5-u3-l1 (reviewer's judgement, no opened source covers mould spores). Dropped fruit also draws wasps.
- Source: https://oeapng.info/download/9411/

**`g5-u4-l2-where-the-rain-goes`** (Where the rain goes; main method `habitat-map`; minor)

- Add: Do not go out, and come straight in, if there is thunder or lightning.
- Add: Check overhead for dead branches before working under trees, and stay out from under them in a strong wind.
- Add: Agree the edges and a recall signal before pairs spread out, and keep every pair in an adult's sight.
- Add: Wash hands with soap and water afterwards, and always before eating or drinking.
- Note: The lesson is timed for "During or just after rain" and one test surface is "the ground under a tree". Pupils measure standing water and what it carries towards drains.
- Source: https://oeapng.info/download/9411/

**`g5-u4-l3-one-change`** (One change for the better; main method `tally-count`; minor)

- Add: The water dish is cleaned outdoors by an adult, or by pupils wearing gloves, and hands are washed afterwards.
- Note: The lesson says the dish "is emptied, cleaned and refilled every week" without saying by whom; a dish used by birds collects droppings.
- Source: https://www.gov.uk/government/publications/health-protection-in-schools-and-other-childcare-facilities/specific-educational-settings-and-populations-additional-health-protection-considerations

### Grade 6

**`g6-u1-l3-line-across-change`** (A line across a change; main method `transect`; minor)

- Add: Check overhead for dead branches before working under trees, and stay out from under them in a strong wind.
- Add: In hot sun work in short spells, with hats, water and shade.
- Note: The prep suggests a line 'from open ground to under a tree' and the Record step is 25 minutes at ground level; neither the lesson nor the transect method mentions overhead branches or heat.
- Source: https://oeapng.info/download/9411/

**`g6-u2-l2-make-a-key`** (Make a key, then break it; main method `key`; minor)

- Add: Check overhead for dead branches before working under trees, and stay out from under them in a strong wind.
- Note: Fallen leaves, seeds and twigs are gathered under trees; the key method does not carry the overhead check.
- Source: https://oeapng.info/download/9411/

**`g6-u3-l2-counting-the-forms`** (Counting the forms; main method `tally-count`; minor)

- Add: Never point binoculars at or near the Sun.
- Note: Binoculars are in the materials but the tally-count method has no Sun caution. In Extend, 'Repeat the tally at a second site' should read 'at a second place in the school grounds', or say that an off-site count comes under the school's visits policy.
- Source: https://science.nasa.gov/eclipses/safety/

**`g6-u4-l3-schoolyard-bioblitz`** (The schoolyard bioblitz; main method `bioblitz`; minor)

- Note: Record says 'finder's initials' and the last safety line allows the teacher to pass records to a wider count. Add to that line: 'without the finders' initials', so that it agrees with the bioblitz method ('records name teams, not children').
- Source: https://learning.nspcc.org.uk/research-resources/briefings/photography-sharing-images-guidance

### Grade 7

**`g7-u2-l1-ten-minutes-flower`** (Ten minutes at a flower; main method `tally-count`; minor)

- Add: Check the ground for sharp objects, stinging plants and animal mess before kneeling or sitting.
- Add: In hot sun work in short spells, with hats, water and shade.
- Note: Pupils sit on the ground beside the patch for two ten-minute counts on a dry, still day; the tally-count method has no ground or heat caution.
- Source: https://science.cleapss.org.uk/Resource/SSS075-Fieldwork.pdf

**`g7-u2-l2-hunters-and-hunted`** (Hunters and hunted; main method `simulation`; minor)

- Add: Know which pupils have a sting allergy, and have their emergency medicine and a first aider on the spot.
- Add: Frogs, toads, newts, lizards, snakes, birds and mammals are watched, not touched.
- Add: Check the ground for sharp objects, stinging plants and animal mess before kneeling or sitting.
- Note: The main method is the modelling game, so the minibeast-search cautions do not appear; the lesson's own list lacks sting allergy, vertebrates found under logs, and a check of the ground where pupils kneel at the chalk square.
- Source: https://www.nhs.uk/conditions/insect-bites-and-stings/

**`g7-u2-l3-three-relationships`** (Three relationships, any ecosystem; main method `species-account`; minor)

- Add: Photographs show plants, animals and fungi only, with no pupils, name labels or house fronts in the frame.
- Note: Groups range over the site photographing evidence; the species-account method has no safety list and the lesson has no line on what may be in the frame.
- Source: https://learning.nspcc.org.uk/research-resources/briefings/photography-sharing-images-guidance

**`g7-u3-l1-where-leaves-go`** (Where dead leaves go; main method `minibeast-search`; moderate)

- Add: Do not take litter from under a bird or bat roost, and keep faces well back from the litter when lifting and smelling it.
- Add: Mark every litter bag on the site plan and lift them all at the end, so that no netting is left where animals could tangle in it.
- Add: Check overhead for dead branches before working under trees, and stay out from under them in a strong wind.
- Note: Step 1 asks pupils to 'note the smell' of litter lifted layer by layer; change to 'note the smell from the tray at arm's length'. The net bags stay out for six weeks and the lesson does not say they are all retrieved. The litter patch is 'under a tree or hedge'.
- Source: https://www.cdc.gov/histoplasmosis/prevention/index.html

**`g7-u3-l2-plant-matter`** (What a plant is made of; main method `fair-test`; minor)

- Add: Check overhead for dead branches before working under trees, and stay out from under them in a strong wind.
- Note: The lesson opens with pupils measuring a tree's girth; the fair-test method has no overhead check.
- Source: https://oeapng.info/download/9411/

**`g7-u3-l3-site-matter-model`** (A model of matter on our site; main method `habitat-map`; minor)

- Add: Wash hands with soap and water afterwards, and always before eating or drinking.
- Note: Applies to Extend ('weigh the leaves swept from one square metre'): swept leaves are handled, with gloves if they come from a path or bin area, and hands are washed.
- Source: https://www.gov.uk/government/publications/health-protection-in-schools-and-other-childcare-facilities/specific-educational-settings-and-populations-additional-health-protection-considerations

**`g7-u4-l1-the-worn-path`** (The worn path; main method `transect`; minor)

- Add: In hot sun work in short spells, with hats, water and shade.
- Note: The Record step is 25 minutes at ground level on open, worn ground such as a goalmouth; the transect method has no heat caution.
- Source: https://www.gov.uk/guidance/looking-after-children-and-those-in-early-years-settings-before-and-during-hot-weather-teachers-and-other-educational-professionals

**`g7-u4-l2-water-life-gauge`** (Water life as a gauge; main method `pond-dip`; moderate)

- Add: Use a plastic jar and a spirit or digital thermometer at the water, not glass or mercury.
- Add: A container pond is agreed with the school first, kept shallow, and placed where younger children cannot reach it unsupervised.
- Note: Materials list 'A thermometer and a clear jar' without saying plastic. Adapt tells the teacher to 'set up a container pond a term ahead: a tub on the paving filled with rainwater' with no word on siting, depth or the school's agreement; standing water left on a school site is a drowning hazard for small children.
- Source: https://oeapng.info/download/1280/

**`g7-u4-l3-which-change-helps`** (Which change would help most?; main method `data-study`; minor)

- Add: Check the ground for sharp objects, stinging plants and animal mess before kneeling or sitting.
- Add: Wash hands with soap and water afterwards, and always before eating or drinking.
- Note: The Baseline step has pupils take quadrat or tray samples; the data-study method carries no ground or hand-washing caution.
- Source: https://science.cleapss.org.uk/Resource/SSS075-Fieldwork.pdf

### Grade 8

**`g8-u1-l1-a-claim-to-test`** (An adaptation is a claim to test; main method `journal-page`; minor)

- Add: Never point binoculars at or near the Sun.
- Note: Binoculars are in the materials; the journal-page method has no Sun caution.
- Source: https://science.nasa.gov/eclipses/safety/

**`g8-u1-l2-selection-two-backgrounds`** (Selection on two backgrounds; main method `simulation`; minor)

- Add: Check the ground for sharp objects, stinging plants and animal mess before kneeling or sitting.
- Add: Wash hands with soap and water afterwards, and always before eating or drinking.
- Note: Hunters pick small cards by hand out of grass or soil for four generations; the lesson and method check only for trip hazards, not for glass or animal mess, and nobody washes hands.
- Source: https://www.cdc.gov/toxocariasis/about/index.html

**`g8-u1-l3-one-species-two-places`** (One species, two places; main method `quadrat`; minor)

- Add: Seed is gathered only from a plant the teacher has identified as a common, harmless weed of the school's own grounds.
- Note: Extend ('gather ripe seed of a common weed of its own grounds') takes material from a living plant the school does not grow, which stretches the SCHEMA rule; keep it, but only for a weed the teacher has named and checked, and run the sowing under the growing-experiment cautions.
- Source: https://science.cleapss.org.uk/Resource/SSS075-Fieldwork.pdf

**`g8-u2-l1-one-limb-many-jobs`** (One limb, many jobs; main method `journal-page`; minor)

- Add: Never point binoculars at or near the Sun.
- Note: Binoculars are in the materials; the journal-page method has no Sun caution.
- Source: https://science.nasa.gov/eclipses/safety/

**`g8-u2-l3-tree-from-features`** (A tree from shared features; main method `key`; minor)

- Add: Know which pupils have a sting allergy, and have their emergency medicine and a first aider on the spot.
- Add: Frogs, toads, newts, lizards, snakes, birds and mammals are watched, not touched.
- Add: Photographs show plants, animals and fungi only, with no pupils, name labels or house fronts in the frame.
- Note: The main method is the key, so the minibeast-search cautions do not appear; the lesson's own list lacks sting allergy and vertebrates found under cover, and groups photograph organisms around the site with no line on the frame.
- Source: https://www.nhs.uk/conditions/insect-bites-and-stings/

**`g8-u3-l1-yes-no-not-sure`** (Yes, no, not sure; main method `phenology-check`; minor)

- Add: Records that leave the class carry the school's name or a team name, never a pupil's name, and no location more exact than the school.
- Note: Applies to Extend ('Exchange protocol sheets and first dates ... with a school in another region'): the filed sheets carry 'the observers' initials', which should be removed before anything is sent.
- Source: https://learning.nspcc.org.uk/research-resources/briefings/photography-sharing-images-guidance

**`g8-u3-l2-warm-corner-cool-corner`** (Warm corner, cool corner; main method `weather-log`; minor)

- Add: Check overhead for dead branches before working under trees, and stay out from under them in a strong wind.
- Note: One of the measuring points is 'under a tree'; the weather-log method has no overhead check.
- Source: https://oeapng.info/download/9411/

**`g8-u4-l1-more-eyes-longer-lists`** (More eyes, longer lists; main method `bioblitz`; moderate)

- Add: All four zones are in the teacher's sight, and a timekeeper stays with each pair so that no group is smaller than three.
- Note: Prep assigns 'zone A two pupils for 5 minutes, zone B two pupils for 20 minutes', which contradicts the bioblitz method ('Teams of at least three'); say that the timekeepers and checkers are posted with the pairs.
- Source: https://oeapng.info/download/1138/

**`g8-u4-l2-lichens-and-air`** (Lichens as a gauge of the air; main method `quadrat`; minor)

- Add: Check overhead for dead branches before working under trees, and stay out from under them in a strong wind.
- Add: Photographs show plants, animals and fungi only, with no pupils, name labels or house fronts in the frame.
- Note: Groups stand at tree trunks for the 25-minute sample with no overhead check, and photograph the grid on the side 'facing the road', where the street beyond can fall in the frame.
- Source: https://oeapng.info/download/9411/

**`g8-u4-l3-monitoring-plan`** (A monitoring plan to hand on; main method `habitat-map`; minor)

- Add: Check the ground for sharp objects, stinging plants and animal mess before kneeling or sitting.
- Add: Wash hands with soap and water afterwards, and always before eating or drinking.
- Add: Every protocol can be carried out on the school site in school hours; pupils measure nothing after dark or off site.
- Note: Groups run their own quadrat, litter or count protocols with no ground or hand-washing caution from the habitat-map method. The list of impacts includes 'lights at night' and 'traffic at the gate', which invite after-dark or roadside measuring unless ruled out.
- Source: https://science.cleapss.org.uk/Resource/SSS075-Fieldwork.pdf

### Grade 9

**`g9-u1-l1-site-and-question`** (A site and a question; main method `habitat-map`; minor)

- Add: In hot sun work in short spells, with hats, water and shade.
- Note: All 75 minutes are outdoors and neither the lesson nor the habitat-map method mentions heat or sun.
- Source: https://www.gov.uk/guidance/looking-after-children-and-those-in-early-years-settings-before-and-during-hot-weather-teachers-and-other-educational-professionals

**`g9-u1-l2-three-sampling-designs`** (Three ways to place a quadrat; main method `quadrat`; minor)

- Add: Pegs and canes are carried point down, and every one is counted back in so that none is left in the ground.
- Note: Materials list 'four canes and string' and 'Pegs or cones to mark corners' with no caution for them; a peg left in mown grass is a hazard to the next user of the ground.
- Source: https://science.cleapss.org.uk/Resource/SSS075-Fieldwork.pdf

**`g9-u2-l1-richness-and-evenness`** (Richness and evenness in two areas; main method `quadrat`; minor)

- Note: The step 'Sample' is 40 minutes of unbroken kneeling work, the longest single block in the grade. Add to its text: 'Stop at the halfway point to stand, drink and check the sheets', as the step 'Midpoint check' does in g9-u4-l2-fieldwork.
- Source: https://www.gov.uk/guidance/looking-after-children-and-those-in-early-years-settings-before-and-during-hot-weather-teachers-and-other-educational-professionals

**`g9-u2-l3-site-against-records`** (Our list against the open records; main method `data-study`; moderate)

- Add: Students working out of the teacher's sight stay in pairs or threes inside agreed edges, with a set time to be back and a way to call the teacher.
- Add: No bare hands under logs or stones, or into holes.
- Add: Frogs, toads, newts, lizards, snakes, birds and mammals are watched, not touched.
- Note: The step 'Timed search' sends groups to 'record every different kind they can find anywhere on the site' with no boundary or supervision line, unlike g9-u1-l1 ('Groups of three stay within sight of an adult'); change 'anywhere on the site' to 'anywhere inside the agreed boundaries'. The small-animal group will turn logs and stones, and the lesson page shows the data-study method's cautions, not the minibeast-search ones.
- Source: https://oeapng.info/download/1138/

**`g9-u3-l2-density-along-gradient`** (Density along a gradient; main method `transect`; minor)

- Add: Check overhead for dead branches before working under trees, and stay out from under them in a strong wind.
- Add: In hot sun work in short spells, with hats, water and shade.
- Note: PREP offers a line 'from the worn centre of a path to its untrodden margin', while the transect method now says 'Do not lay the tape across a path or track that others are using'; add to PREP 'on a path closed to others for the session, never a route used by vehicles'. PREP also offers a line 'into the shade of a tree', and the 35-minute sampling step sits inside a 90-minute outdoor block.
- Source: https://oeapng.info/download/9411/

**`g9-u3-l3-carrying-capacity`** (Crowding and carrying capacity; main method `fair-test`; minor)

- Add: Check the ground for sharp objects, stinging plants and animal mess before kneeling or sitting.
- Note: The step 'Field check' has students counting seedlings with a card frame 'beneath a parent tree, in a paving crack or on a patch of bare soil'; the lesson's cautions cover scissors, compost and hand washing but not the ground they kneel on.
- Source: https://science.cleapss.org.uk/Resource/SSS075-Fieldwork.pdf

**`g9-u4-l1-plan-and-pilot`** (Plan, review and pilot; main method `habitat-map`; minor)

- Add: Work stays inside the agreed boundaries, in groups of at least three, within sight of an adult.
- Add: Know which students have a sting allergy, and have their emergency medicine and a first aider on the spot.
- Note: The 25-minute step 'Pilot' sends every group out with a different method but the lesson carries no boundary or supervision line; the sentence proposed is the one already used in g9-u4-l2-fieldwork. The PREP list of permitted methods includes 'a timed count of insects visiting flowers' and 'a small-animal search', so sting allergies need checking before groups choose.
- Source: https://oeapng.info/download/1138/

**`g9-u4-l2-fieldwork`** (Fieldwork; main method `quadrat`; minor)

- Add: Know which students have a sting allergy, and have their emergency medicine and a first aider on the spot.
- Note: Step 'Check' has each group write 'the date, time, weather, temperature, names and roles at the top of the data sheet', and g9-u4-l3 files the raw sheets 'so that next year's class can repeat the studies'. Change 'names and roles' to 'the group's name and each member's role', so that sheets kept beyond the year or shown outside the class carry no student names. Groups may be running flower-visit counts or small-animal searches, so the sting allergy check belongs on this page as well as in each plan.
- Source: https://www.nhs.uk/conditions/insect-bites-and-stings/

**`g9-u4-l3-findings-and-proposal`** (Findings and a proposal; main method `data-study`; minor)

- Note: EXTEND says 'the class carries out the proposal on a small marked area'. Add: 'Any digging, planting or use of tools for this is done under the school's own risk assessment.' No caution is needed for the lesson itself, which is indoors.
- Source: https://science.cleapss.org.uk/Resource/SSS075-Fieldwork.pdf

### Grade 10

**`g10-u1-l1-character-table`** (Characters you can see; main method `journal-page`; moderate)

- Add: No bare hands under logs or stones, or into holes.
- Add: Frogs, toads, newts, lizards, snakes, birds and mammals are watched, not touched.
- Add: Where ticks occur, cover legs for work in long grass or leaf litter, and check skin and clothes afterwards.
- Add: Check the ground for sharp objects, stinging plants and animal mess before kneeling or sitting.
- Add: In hot sun work in short spells, with hats, water and shade.
- Note: The step 'Find the organisms' says 'Animal teams use the minibeast search', but the lesson's main method is journal-page, so none of the minibeast-search cautions appear on the lesson page. Either add these sentences or name minibeast-search as the main method. Where venomous snakes, spiders or scorpions live, the method's rule that only the adult turns logs and stones should be repeated here too. Scoring 'where it is, with a hand lens' for 30 minutes means kneeling in vegetation and leaf litter.
- Source: https://science.cleapss.org.uk/Resource/SSS075-Fieldwork.pdf

**`g10-u1-l3-accepted-tree`** (Our tree and the accepted tree; main method `photo-id`; minor)

- Add: No bare hands under logs or stones, or into holes.
- Add: Frogs, toads, newts, lizards, snakes, birds and mammals are watched, not touched.
- Note: The outdoor step 'Look again' returns teams with 'trays and pots' to the animals found under cover in g10-u1-l1; the photo-id method's cautions do not cover searching under logs and stones.
- Source: https://science.cleapss.org.uk/Resource/SSS075-Fieldwork.pdf

**`g10-u2-l1-homology-hunt`** (One structure, many jobs; main method `journal-page`; minor)

- Add: Never point binoculars at or near the Sun.
- Add: Nothing is picked from a living plant.
- Add: In hot sun work in short spells, with hats, water and shade.
- Note: Materials list 'Binoculars if there are any' with no caution. Pairs 'find and draw' bud scales, flower parts, spines, tendrils and seed leaves, and EXTEND has them examine a many-petalled flower for stamens that are partly petal; unlike the other Grade 10 outdoor lessons this one does not say that nothing is picked. Add to the step 'Hunt in plants': 'Structures are drawn where they grow; nothing is pulled off or opened up.'
- Source: https://science.nasa.gov/eclipses/safety/

**`g10-u2-l2-analogy-and-convergence`** (One job, many structures; main method `sit-spot`; moderate)

- Add: Never point binoculars at or near the Sun.
- Add: Know which local climbing plants irritate the skin, and work out how each one holds on by looking, not touching.
- Add: Know which students have a sting allergy, and have their emergency medicine and a first aider on the spot.
- Add: Wash hands with soap and water afterwards, and always before eating or drinking.
- Note: Students sit with binoculars at 'a spot with flowers or open sky where flying animals can be watched', which is the setting in which binoculars are most likely to sweep across the Sun. The step 'Find the climbers' has students examining twining stems, tendrils, clinging roots and sticky pads on fences and walls; several of the commonest climbers and scramblers irritate or blister skin, and the lesson warns only that 'Hooks and prickles are looked at, not gripped'. The watch is held 'When insects are flying', beside flowers.
- Source: https://science.nasa.gov/eclipses/safety/

**`g10-u3-l1-measuring-variation`** (Measuring variation in one population; main method `tally-count`; minor)

- Add: Choose a plant that is known to be harmless to handle, since every student will hold its leaves.
- Add: Where ticks occur, cover legs for work in long grass or leaf litter, and check skin and clothes afterwards.
- Add: In hot sun work in short spells, with hats, water and shade.
- Note: The method written in 'Define the measurement' has each leaf 'held gently flat against the ruler', so over a hundred plants are handled; PREP should say that the chosen plant must not be one that stings, irritates or is poisonous. Plants are measured in 'mown or unmown ground' for 35 minutes within a 90-minute outdoor block, and the tally-count method carries no tick or heat caution.
- Source: https://www.cdc.gov/ticks/prevention/index.html

**`g10-u3-l2-two-environments`** (One species, two environments; main method `fair-test`; minor)

- Add: Where ticks occur, cover legs for work in long grass or leaf litter, and check skin and clothes afterwards.
- Note: The step 'Top up the sample' repeats the kneeling measurements in 'mown and unmown ground'; the fair-test method shown on this page has no tick caution.
- Source: https://www.cdc.gov/ticks/prevention/index.html

**`g10-u3-l3-selection-simulation`** (Selection you can count; main method `simulation`; minor)

- Add: Check the ground for sharp objects, stinging plants and animal mess before kneeling or sitting.
- Add: Wash hands with soap and water afterwards, and always before eating or drinking.
- Note: Students pick 100 pieces off grass, bare ground or tarmac by hand for four or five generations; the lesson's cautions cover litter and running only. PREP names 'tarmac' as a background: add 'not a car park or any surface vehicles use'.
- Source: https://www.gov.uk/government/publications/health-protection-in-schools-and-other-childcare-facilities/specific-educational-settings-and-populations-additional-health-protection-considerations

**`g10-u4-l1-reading-range-maps`** (What a range map shows; main method `data-study`; minor)

- Add: Know which local animals sting or bite before going out, and leave those alone.
- Add: No bare hands under logs or stones, or into holes.
- Note: The step 'Record five' has groups finding 'two small animals' and the lesson allows them to be 'held briefly in a pot', but, unlike g10-u1-l1 and g10-u1-l3, this page says nothing about animals that sting or bite or about reaching under cover.
- Source: https://science.cleapss.org.uk/Resource/SSS075-Fieldwork.pdf

**`g10-u4-l2-habitat-islands`** (Islands in the school grounds; main method `habitat-map`; minor)

- Add: Where ticks occur, cover legs for work in long grass or leaf litter, and check skin and clothes afterwards.
- Add: Nothing is picked from a living plant.
- Note: Groups 'search the whole patch' of rough ground, grass strips and tree pits for 35 minutes and count kinds of plant; the lesson does not say that plants are named by looking and not pulled up. Measuring 'its distance from the nearest large patch' with a tape or trundle wheel can take students across paths and vehicle routes: add to the step 'Measure': 'Distances across a road or a car park in use are read from the site plan, not measured on the ground.'
- Source: https://www.cdc.gov/ticks/prevention/index.html

### Grade 11

**`g11-u1-l1-school-flora`** (A flora of the school grounds; main method `photo-id`; minor)

- Add: Students working out of the teacher's sight stay in pairs or threes inside agreed edges, with a set time to be back and a way to call the teacher.
- Add: Where ticks occur, cover legs for work in long grass or leaf litter, and check skin and clothes afterwards.
- Note: Pairs spread over the whole site for the 40-minute 'Survey' step ('Give each pair a zone'); the lesson sets no return time, edges or way to reach the teacher.
- Source: https://oeapng.info/download/1138/

**`g11-u1-l2-recorded-uses`** (Recorded uses: food, medicine, material, meaning; main method `species-account`; moderate)

- Add: Students record the use, the tradition and the source only; preparations and amounts are not copied down.
- Add: A grade describes the evidence from trials and is not advice; nobody starts, stops or swaps a medicine because of it.
- Add: A student with a question about their own health is pointed to a doctor, a pharmacist or the school nurse.
- Note: Self-medication drift. (a) Step 'Back to the plants' asks for 'a journal page of the parts a user would need to recognise'; reword to 'a journal page of the parts that identify the plant', so the page is not framed as a gatherer's guide. (b) Step 'Search' sends pairs to the Apothecary for plants they have just located and identified on their own site; Apothecary entries carry a 'preparations' section with form, method and amount (451 of the 1,037 entries in data/apothecary.built.json give an amount, and 875 give a preparation). Add to that step: 'The preparations section is not read out or copied.' (c) Step 'Sort the claims' models with 'its use for depression is graded strong'; depression is a condition some students in the room will have. Keep the example but add: 'Say plainly that the grade describes trials, that it is not advice, and that the same entry's interaction warnings are the reason no one should take it without a doctor or pharmacist.'
- Source: https://science.cleapss.org.uk/Resource/SSS075-Fieldwork.pdf

**`g11-u2-l1-wild-and-tamed`** (Wild seed, tamed seed; main method `fair-test`; minor)

- Add: Where ticks occur, cover legs for work in long grass or leaf litter, and check skin and clothes afterwards.
- Note: Step 'Seed outside' works in a patch of grass left to seed. Extend suggests 'a seed mix sold for wild birds': such mixes are not food grade and often contain peanuts, so add 'check the label for nuts against the class's allergy list, and handle it as non-food' (reviewer's judgement; no source opened). Dishes kept damp for ten days can grow mould: discard any mouldy dish unopened (reviewer's judgement).
- Source: https://www.cdc.gov/ticks/prevention/index.html

**`g11-u2-l3-crop-wild-relatives`** (Wild relatives on the doorstep; main method `photo-id`; moderate)

- Add: Plants of the carrot and nightshade families are looked at and photographed without being touched: some have sap that blisters skin in sunlight, and some are deadly.
- Note: Step 'Search' says 'Plants are examined where they grow' with hand lenses, and the lesson's caution says 'Do not pick' but not 'do not touch'; students will steady a stem to use a lens. The carrot family includes giant hogweed and its relatives. Change 'Plants are examined where they grow.' to 'Plants are examined where they grow; those the teacher has marked as poisonous or irritant are examined without touching.'
- Source: https://www.rhs.org.uk/weeds/giant-hogweed

**`g11-u3-l2-grading-a-remedy`** (Grading one remedy; main method `evidence-review`; serious)

- Add: A pair's closing sentence states the grade of the evidence, never that a remedy works or is safe to use.
- Note: Closest approach to self-medication in the year. Materials: 'One Apothecary entry for each pair, printed with the evidence grades covered'. Apothecary entries include a 'preparations' section giving form, method and amount (for example the goldenseal entry the lesson cites reads 'about 3 g per day'), and Prep assigns entries for plants 'on the class flora', that is, plants growing on the school site which the same students located and identified to 'certain' in Unit 1. A printed sheet therefore puts identity, location, preparation, amount and a grade such as 'strong' in one pair of hands. Change Materials to 'One Apothecary entry for each pair, printed with the evidence grades covered and the preparations section (form, how, amount) removed'. Change step 'Start from the plant' from 'in what recorded form' to 'in what form the source records it (for example leaf, or root extract), without amounts'. In step 'Close', change 'reads out its claim and grade in one sentence' to 'reads out its claim and the grade of the evidence in one sentence of the form "the evidence that ... is graded ..."'. The site owner should also decide whether lesson links into the Apothecary should open a view without the preparations section. The evidence-review method in methods.json now carries the caution 'Show or print the entry without its preparation and amount lines, and copy no dose or recipe into notes.', which will appear on this lesson's page.
- Source: https://science.cleapss.org.uk/Resource/SSS075-Fieldwork.pdf

**`g11-u3-l3-dose-and-poison`** (The dose and the poison; main method `fair-test`; moderate)

- Add: The marked plans are collected by the teacher at the end, and are not displayed, photographed or taken home.
- Note: Step 'Poison audit' has each pair produce a plan of every poisonous plant on the site 'with the part the sheet records as toxic'. In students' hands that is a map to poisons; the lesson only gives a copy to the site manager. Add the collection rule, and add to Prep: 'Check with pastoral staff whether the topic of poisoning is difficult for any student in the class.' (reviewer's judgement on safeguarding; the plant-handling rules themselves are sound).
- Source: https://science.cleapss.org.uk/Resource/SSS075-Fieldwork.pdf

**`g11-u4-l2-harvest-model`** (How much can be taken? A harvest model; main method `tally-count`; minor)

- Add: Check overhead for dead branches before working under trees, and stay out from under them in a strong wind.
- Note: Step 'Size classes' has groups measuring stem width under 'a common tree' for 25 minutes; neither the lesson nor the tally-count method mentions overhead hazards.
- Source: https://oeapng.info/download/9411/

**`g11-u4-l3-who-decides`** (Who decides? A hearing; main method `evidence-review`; moderate)

- Add: Apothecary entries are printed with the preparation and amount lines removed, and no dose or method of preparation is copied into notes.
- Add: Anything sent to a person outside the school goes through the teacher and under the school's name.
- Note: Materials: the case file holds 'the Apothecary entry for the use that drives demand'; print it without the preparations section (the goldenseal example gives an amount per day). Extend: 'Write a one-page briefing for a real decision-maker of the student's choice'; add 'If it is sent, the teacher sends it, in the school's name, without the student's full name or contact details.'
- Source: https://science.cleapss.org.uk/Resource/SSS075-Fieldwork.pdf

### Grade 12

**`g12-u1-l1-finding-a-question`** (From noticing to a question; main method `notice-wonder`; moderate)

- Add: Students working out of the teacher's sight stay in pairs or threes inside agreed edges, with a set time to be back and a way to call the teacher.
- Add: Never point binoculars at or near the Sun.
- Add: A fixed camera is placed only with the school's permission, pointed where people do not pass, and any image of a person is deleted at once.
- Note: Lesson safety gives approved sites, sight of a partner and a return time, but no edges and no way to reach the teacher. Materials include binoculars. Adapt offers 'a fixed camera' as a study tool: a camera left running on a school site will photograph pupils and passers-by unless it is sited to avoid them, which breaks the rule that photographs are never of pupils.
- Source: https://oeapng.info/download/1138/

**`g12-u1-l2-proposal-review`** (The proposal and its method review; main method `data-study`; moderate)

- Add: Each student's site, route, times and check-in arrangement are agreed with the teacher in a written risk assessment before any independent fieldwork begins.
- Add: Fieldwork away from school or outside lesson time is done with a partner or an adult and with a parent's knowledge; no student surveys alone, near water, beside roads or after dark.
- Note: This is the gate for the whole project. The lesson's caution ('Water, roads, heights, tools, working alone and working outside school hours each need the school's own assessment') leaves lone and out-of-hours work open to approval. The guidance on remote supervision asks for more than a signed form: participants judged competent, a known site with out-of-bounds areas, parents aware of the supervision arrangement, a way to communicate and emergency numbers, set check-in times whose breach triggers a procedure, and a clear end point. Add to the proposal template's headings, after 'risks, ethics and permissions': 'who knows where I am and when I will check in; emergency contact; landowner's permission; parent or carer informed'. Add to the review form's question 'is it safe and harmless' the words 'and never done alone'. If any proposal counts or questions people, add 'People who are interviewed or surveyed give their consent, and no names are recorded.'
- Source: https://oeapng.info/download/1138/

**`g12-u1-l3-the-pilot`** (The pilot; main method `quadrat`; minor)

- Add: No bare hands under logs or stones, or into holes.
- Note: Lesson safety allows that 'anything moved, such as a log or stone, is put back as it was', but the quadrat method carries none of the cautions for turning cover.
- Source: https://science.cleapss.org.uk/Resource/SSS075-Fieldwork.pdf

**`g12-u2-l1-first-data-session`** (The first full session and the field notebook; main method `journal-page`; moderate)

- Add: Fieldwork away from school or outside lesson time is done with a partner or an adult and with a parent's knowledge; no student surveys alone, near water, beside roads or after dark.
- Add: In hot sun work in short spells, with hats, water and shade.
- Note: Step 'Plan the run' fixes 'the calendar of sessions for the coming weeks', which takes fieldwork outside the timetabled lesson; it requires a named partner and the signed risk assessment but not that anyone knows the session is happening. Add to that step: 'A parent or carer has the calendar, and a named adult at school is told when each session outside lesson time starts and ends; a missed check-in is followed up.' The 'Collect' step is 45 minutes of continuous outdoor work, the longest single step in the curriculum.
- Source: https://oeapng.info/download/1138/

**`g12-u2-l2-records-worth-sharing`** (Records someone else can use; main method `photo-id`; minor)

- Add: Initials stay on the class copy and are removed from any record that leaves the school.
- Note: Privacy is handled carefully here. Two small points. (a) The record form has 'observer and identifier as initials' and the caution allows shared records to show students 'as initials at most'; with a school name, a date and a small class, initials can identify a student, and shared records need only the school as observer. (b) The record carries 'place' with 'uncertainty in metres' and is entered in the class journal, while the teacher-facing safety page says 'Class records carry no map coordinates'; one of the two statements needs changing.
- Source: https://cy.ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-a-code-of-practice-for-online-services/code-standards/

**`g12-u4-l2-talk-at-the-site`** (The talk: telling the public, at the site; main method `habitat-map`; moderate)

- Add: Visitors are asked not to film, record or photograph students, and any programme, poster or announcement gives first names at most.
- Add: A member of staff stays with each group of visitors, and no student is left alone with a visitor.
- Note: The audience may include 'families, or a local natural history or conservation group'. The lesson's caution covers photographs only, not video or sound, and does not say how speakers are named. Each student stands at a separate stop on the route; say that staff walk with the audience.
- Source: https://learning.nspcc.org.uk/research-resources/briefings/photography-sharing-images-guidance

**`g12-u4-l3-records-and-locations`** (Records, locations and leaving the site; main method `data-study`; minor)

- Add: Anything sent to a person outside the school goes through the teacher and under the school's name.
- Note: Step 'Clear the site': 'Each writes a line of thanks to the landowner or site manager, to be sent with a summary of the findings'; change to '... to be sent by the teacher, signed by the class, with a summary of the findings'. Step 'Decide and document' passes records 'to the recording scheme the school has chosen': add to Prep that families are told once, in writing, that class records are shared with that scheme under the school's name.
- Source: https://cy.ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-a-code-of-practice-for-online-services/code-standards/

## Page-level proposals

These are in `safety.json` under `page`. Each entry names a section heading as it stands on the page, the sentences to add at the end of that section, in order, and any replacement. In every `replace`, `old` is the complete existing paragraph exactly as it appears in the `p` array of `src/i18n/s/school.ts` (two of them hold two sentences), and `new` replaces the whole paragraph. The Spanish text will need the same changes. The file was not edited.

What is missing, wrong or overstated on the page as it stands:

- **Missing.** The section headed "Water, tools and heights" says nothing about tools and nothing about roads. There is nothing on blue-green algae, on telling families after pond work, on ticks beyond a word, on what to do in an allergic emergency, on cuts and tetanus, on dead birds and feathers, on bats, on droppings, on irritant plants, on looking at the Sun, on head counts, on taking first aid and emergency medicine, or on older students working out of sight.
- **Too weak.** "Hands are washed after every session outdoors" should say soap and running water, before eating, and that gel is not a substitute (UKHSA, FSC, CDC).
- **Stated more confidently than the guidance supports.** "That decision is the school's" (about student accounts): under COPPA the duty also lies with the site, and the school can consent only for educational use and only with notice from the site. "Class records carry no map coordinates" is true of the class journal table, which has no coordinate fields, but several lessons and methods link to the personal journal, outing counter and journal map, which can save a position to about 100 metres, and `g12-u2-l2` has students record a place with an uncertainty in metres.
- **Sound as written.** The rules on tasting, on fungi, on watching animals where they are, on collecting only what has fallen, on photographs and on remedies agree with the guidance; the fungi rule is stricter than the British Mycological Society's advice, which is reasonable for young children.

### Before you go

- Replace: "Walk the route yourself first. Note boundaries, water, roads, steep ground, litter, and plants that sting or irritate."
  - With: "Walk the route yourself first, and again after a storm or building work. Note boundaries, water, roads, steep ground, litter, broken glass, animal mess, dead branches overhead, and plants that sting or irritate."
- Add: "Take a first-aid kit, a charged phone and each pupil's own emergency medicine, have someone trained in first aid with the class, and tell the school office where the class is going and when it will be back."
- Source: https://science.cleapss.org.uk/Resource/SSS075-Fieldwork.pdf

- Add: "These rules were written to be used anywhere, so they cannot know your local animals, plants, diseases, weather or law: your own risk assessment supplies those, and it should deal with the real risks of the place rather than add paperwork."
- Source: https://www.hse.gov.uk/education/school-trips.htm

- Add: "No single adult-to-child ratio suits every class or place: decide it by risk assessment, thinking of the youngest pupils, the nearest hazard and what happens if one adult has to leave with a child."
- Source: https://oeapng.info/download/1142/

- Add: "Parents and other helpers follow the school's safeguarding policy: an adult who has not been through the school's checks is not left alone with pupils."
- Source: https://learning.nspcc.org.uk/research-resources/briefings/recommended-adult-child-ratios-working-with-children

- Add: "Count the class out and count it back in, and count again at water, at a road and whenever groups split up."
- Add: "Older students may work out of the teacher's sight only inside agreed edges, in pairs or threes, with a set time to be back and a way to call the teacher; nobody works alone near water, beside a road, off the site or after dark."
- Source: https://oeapng.info/download/1138/

- Add: "In hot weather go out early or late, keep to shade, take water and hats, avoid vigorous activity, and bring the lesson indoors when a heat warning is in force."
- Source: https://www.gov.uk/guidance/looking-after-children-and-those-in-early-years-settings-before-and-during-hot-weather-teachers-and-other-educational-professionals

- Add: "When the UV index is 3 or more, rely first on shade, covering clothes and broad-brimmed hats, and use sunscreen as your school's policy allows."
- Source: https://www.who.int/news-room/fact-sheets/detail/ultraviolet-radiation

- Add: "Nobody looks at the Sun, and binoculars, cameras and hand lenses are never pointed at it."
- Source: https://science.nasa.gov/eclipses/safety/

- Add: "Where ticks occur, wear long trousers tucked into socks, keep to short grass and paths where the lesson allows, check skin and clothes afterwards, tell families to check again at home, and have any tick removed promptly with fine tweezers or a tick tool."
- Source: https://www.nhs.uk/conditions/lyme-disease/

- Add: "After a sting or bite, swelling of the lips, face or throat, wheezing, faintness or collapse is an emergency: give the pupil's own adrenaline injector if they have one and call the emergency number at once."
- Source: https://www.nhs.uk/conditions/insect-bites-and-stings/

- Add: "Stay out from under trees in a strong wind, check them again after a storm, and come indoors if a thunderstorm threatens."
- Source: https://oeapng.info/download/9411/

### Living things

- Replace: "Fungi are looked at and photographed. Hands are washed after every session outdoors."
  - With: "Fungi are looked at and photographed. Hands are washed with soap and running water after every session outdoors, and always before eating or drinking; hand gel is not a substitute, least of all on soiled hands."
- Add: "Where there is no tap near the site, take water, soap and paper towels with the class."
- Source: https://www.gov.uk/government/publications/health-protection-in-schools-and-other-childcare-facilities/specific-educational-settings-and-populations-additional-health-protection-considerations

- Add: "Cover cuts and grazes before pupils handle soil, compost, leaf litter or water; clean any wound at once, and get medical advice the same day for a deep or dirty wound or for a pupil who may not be vaccinated against tetanus."
- Source: https://www.nhs.uk/conditions/tetanus/

- Replace: "Birds, mammals, reptiles, amphibians, nests and eggs are never handled. Find out which local animals bite or sting, and leave those alone."
  - With: "Birds, mammals, reptiles, amphibians, fish, nests and eggs are never handled, and dead animals, feathers, bones and droppings are not picked up. Find out which local animals bite or sting, and leave those alone."
- Add: "A sick or dead wild bird is not touched: keep the class away from it and report it as your country asks."
- Source: https://www.gov.uk/guidance/report-dead-wild-birds

- Add: "Bats are never touched, alive or dead, and a bite or scratch from any wild mammal is washed with soap and water and seen by a doctor the same day."
- Source: https://www.cdc.gov/rabies/prevention/bats.html

- Add: "Keep the class away from ground and ledges thick with bird or bat droppings, and never sweep, dig or sieve them."
- Source: https://www.cdc.gov/histoplasmosis/prevention/index.html

- Add: "Where venomous snakes, spiders or scorpions live, learn which they are, let only the adult turn logs and stones, have pupils wear closed shoes, and put no hand where eyes cannot see."
- Source: https://www.who.int/news-room/fact-sheets/detail/snakebite-envenoming

- Add: "Learn the plants of your region that burn, blister or poison, such as giant hogweed or poison ivy, before the first lesson; keep the class clear of them, and if sap touches skin wash it at once, keep it out of sunlight and get medical advice."
- Source: https://www.rhs.org.uk/weeds/giant-hogweed

- Add: "Clean mud from boots and dry nets and trays before visiting another site, and never move water, plants or animals from one place to another."
- Source: https://oeapng.info/download/14861/

### Water, tools and heights

- Replace: "Any lesson at a pond, stream or shore needs its own risk assessment, shallow firm edges, small groups and an adult at the water."
  - With: "Any lesson at a pond, stream or shore needs its own risk assessment, shallow firm edges, small groups, and an adult at the water who has worked out how to reach anyone who slips in."
- Add: "Pupils kneel to dip and do not enter the water; a stream is checked again after rain, and a shore needs the tide times."
- Source: https://oeapng.info/download/1280/

- Add: "Do not use water that has a green or blue-green scum, paint-like streaks, a bad smell or dead fish, or that lies below a sewage outfall: a toxic bloom cannot be told from a harmless one by eye."
- Source: https://www.gov.uk/government/publications/algal-blooms-advice-for-the-public-and-landowners/algal-blooms-advice-for-the-public-and-landowners

- Replace: "Cover cuts, keep hands away from faces, and wash with soap afterwards."
  - With: "Cover cuts with waterproof plasters, keep wet hands away from faces, and wash with soap afterwards."
- Add: "Tell families when a class has worked with pond, stream or canal water: a flu-like illness in the four weeks afterwards should be mentioned to a doctor, together with the fieldwork."
- Source: https://www.field-studies-council.org/wp-content/uploads/2025/05/OCoP-L6.1-App2.1-FSC-Customer-Information-v3-May-2025.pdf

- Add: "A pond or a tub of water on the school site is a drowning risk to young children at all times, not only in lessons: keep it shallow, in view, and fenced or covered."
- Source: https://www.rospa.com/water-safety/pond-safety

- Add: "Trowels, canes, pegs and mallets are counted out and counted back in, carried point down and used with clear space around the user; outdoors use plastic containers, not glass."
- Source: https://science.cleapss.org.uk/Resource/SSS075-Fieldwork.pdf

- Add: "Any lesson that leaves the gate, or works beside a road or car park, needs the school's own risk assessment, an adult at the front and the back of the line, and nobody walking backwards or looking through a lens near traffic."
- Source: https://oeapng.info/download/1138/

### Children's privacy

- Replace: "Photographs are of plants, animals and fungi, never of pupils."
  - With: "Photographs are of plants, animals and fungi, never of pupils. Check the background before a photograph is kept: no faces, name labels, school badges or house fronts."
- Add: "Switch off location tagging on the camera, or remove the location before a photograph leaves the device."
- Add: "Use school devices, or pupils' own only where your school's policy allows it."
- Add: "Records and photographs sent to another school, a recording scheme or a public event carry the school's name or a team's name, never a pupil's."
- Source: https://learning.nspcc.org.uk/research-resources/briefings/photography-sharing-images-guidance

- Replace: "Younger pupils need no accounts. The class journal belongs to the teacher's account, and pupils appear only as the first names or table names the teacher types in."
  - With: "Younger pupils need no accounts. The class journal belongs to the teacher's account, and pupils appear only as the first names or table names the teacher types in. Initials or table names are better still; never surnames, and nothing about a child's health, behaviour or home goes in a note."
- Replace: "Class records carry no map coordinates. The only place stored is the school's own location, kept to about a kilometre."
  - With: "Records in the class journal carry no map coordinates. The only place stored with a class is the school's own location, kept to about a kilometre."
- Add: "A family, or a very small school in a thinly settled place, should give the nearest town rather than its own position."
- Add: "The personal journal, outing counter and journal map that some lessons link to belong to whoever is signed in and can save a position; use them on the teacher's account, at school, and do not ask pupils to record sightings at home."
- Add: "A student who joins with their own account gives a first name only, leaves the public profile switched off, and adds no photographs that show people."
- Add: "The Identification Desk names a photograph on the device, but the optional second opinion sends the photograph to an outside AI service: use it only for photographs with no people in them, and only if your school's policy allows."
- Source: https://cy.ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-a-code-of-practice-for-online-services/code-standards/

- Replace: "Students old enough to hold their own account under your country's rules, and your school's, may join a class with its code. That decision is the school's."
  - With: "Students old enough to hold their own account under your country's law and your school's policy may join a class with its code. Check both before giving out a code; where there is any doubt, keep the class on the teacher's journal."
- Add: "As a guide, United States law requires a parent's verifiable consent, or the school's consent for educational use only, before a child under 13 gives personal information to a website."
- Source: https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions

- Add: "In the European Union a child can consent alone to an online service only from the age of 16, or from a lower age, never below 13, where the country has set one."
- Source: https://gdpr-info.eu/art-8-gdpr/

- Add: "In the United Kingdom that age is 13."
- Source: https://cy.ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/children-and-the-uk-gdpr/what-are-the-rules-about-an-iss-and-consent/

### Medicinal and poisonous plants

- Add: "Poisonous and medicinal plants are studied from the page, from photographs or growing where they stand; they are not picked, handled or brought indoors."
- Source: https://science.cleapss.org.uk/Resource/SSS075-Fieldwork.pdf

- Add: "Students are not asked about their own or their family's medicines, illnesses or home remedies, and a student with a question about their own health is pointed to a doctor, a pharmacist or the school nurse."
- Add: "The Apothecary's evidence grades describe what published studies found; they are not advice to use a remedy, and the class is told so."
- Source: https://cy.ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-a-code-of-practice-for-online-services/code-standards/

## What the site collects, set against the guidance

Read from `supabase/004_school.sql`, `supabase/schema.sql` and the site's privacy page; no code was changed.

- The class journal (`school_observations`) has no coordinate or photograph fields, and pupils without accounts appear only as a label of up to 40 characters typed by the teacher. The school's position is rounded to two decimal places of a degree before it is stored. This is in line with data minimisation and with COPPA's treatment of coarse location.
- A student who joins with a class code needs a personal account: an email address, a display name, and from then on a private journal that can hold photographs and positions rounded to about 100 metres, with an optional public profile that is off by default. Nothing in the sign-in or the join step asks an age, and neither the safety page nor the privacy page states a minimum age.
- Photographs attached to sightings are stored at long, unlisted addresses that are not password-protected, and the optional "second opinion" sends a photograph to an outside AI service. Both are reasons for the rule that no photograph shows a person, and for saying so on the safety page.

## Open questions

For the owner:

1. **Minimum age for a student account.** The page says the decision is the school's. Under COPPA the operator of a site that knowingly takes personal information from children under 13 needs a parent's verifiable consent, or a school's consent given for educational use only and after full notice from the operator; under the UK Children's Code a provider of a service used in schools may be in scope. Decide and state a minimum age for student accounts, say what a school is consenting to, and consider whether students who join with a class code should have the public profile, saved positions and the "second opinion" switched off.
2. **Apothecary entries in Grade 11.** Should lesson links into the Apothecary open a view without the preparations section, so that the rule does not depend on a teacher covering part of a printed sheet?
3. **Cautions from more than one method.** The lesson page shows the main method's cautions only. Either apply the `add_safety` sentences or let a lesson name further methods whose cautions are shown as well.
4. **Coordinates.** The safety page says class records carry none; `habitat-map` links to "Pins for the class's recorded finds", and `g12-u2-l2` records a place with an uncertainty in metres. Decide which records may hold a position and make the three agree.
5. **Sentences that rest on judgement.** No opened source states these, and a school with CLEAPSS or ASE membership should check them against P242, P064 and "Be Safe!": spirit or digital thermometers in place of mercury; plastic in place of glass outdoors; raw beans and seeds not put in mouths; mouldy or rotting material and pupils with asthma; dust from dried compost; celery and bird-seed mixes as allergens; shared blindfolds; the direction in which a log is lifted.
6. **Spanish.** Every accepted change to the page needs making in the Spanish text as well, and the cautions in `methods.json` are in English only.

For each school, because the answer depends on national law or local conditions:

7. **Age of digital consent.** It is 13 in the United States (COPPA) and the United Kingdom, and between 13 and 16 in the European Union depending on the member state. No official list of the member states' ages could be opened, so the school must check its own country's.
8. **Consent and ratios.** Whether written parental consent is needed for an off-site lesson, for a photograph, or for a member of staff to apply sunscreen; and what adult-to-child ratio applies. Guidance for school-age pupils sets no fixed ratio, but early-years law in some countries does (England's statutory framework for under-fives is cited by the OEAP and was not read here).
9. **Protected species and places.** Whether handling an amphibian, approaching a nest, or collecting fallen material is restricted by law where the school is. The curriculum's rule (watch, do not handle; collect only what has fallen) is the safe default, but some species may not be disturbed at all and some sites allow no collecting.
10. **Local hazards this review did not research.** The sources read are mostly British and American. A school elsewhere must take local advice on venomous animals, rabies, tick-borne and mosquito-borne disease, and infections carried by fresh water in the tropics, before lessons that involve logs and stones, water dishes, container ponds or pond and stream water. Where bird flu is circulating, national veterinary advice may rule out bird feeders, water dishes and any contact with feathers.
11. **Medicines and first aid.** Who may carry and give an adrenaline injector or an inhaler, and what first-aid cover an outdoor lesson needs, are set by national rules and school policy.
12. **Hand washing where there is no tap.** The guidance does not accept hand gel as a substitute after soil, animals or pond water. A school with no running water near its outdoor site has to decide how water, soap and towels get there.
13. **Length of sessions.** No authoritative body gives a length in minutes for an outdoor lesson at a given age. The framework's bands are reasonable and the lessons keep to them, but they are the curriculum's own figures, and a teacher should shorten a session for the class in front of them.
