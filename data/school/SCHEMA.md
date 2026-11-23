# The Nature Library School: curriculum data

`framework.json` holds the strands, the five age bands and one line of focus for each grade.
`methods.json` is the observation toolkit: the field methods lessons are built on.
`grades/<id>.json` is one file per grade (`k`, `1` … `12`). `node scripts/build-school.mjs` checks them all and
writes `data/school.built.json`; `node scripts/build-school.mjs --check data/school/grades/3.json` checks one file.

## A grade file

```jsonc
{
  "id": "3",                       // "k", "1" … "12": must match the file name
  "overview": "Two or three sentences for the teacher on what this year is about.",
  "outcomes": ["By the end of the year pupils can …"],     // 4 to 6
  "routines": [{ "method": "sit-spot", "how": "One sentence on how this class uses it all year." }],  // 2 to 3, method ids from methods.json
  "units": [                       // exactly 4
    {
      "id": "g3-u1",               // g<grade>-u<n>
      "title": "From seed to seed",
      "question": "The question the unit answers, in a child's words.",
      "weeks": 6,
      "summary": "Two sentences.",
      "lessons": [                 // exactly 3
        {
          "slug": "g3-u1-l1-bean-diary",       // g<grade>-u<n>-l<n>-<two-or-three-words>, unique, lower case
          "title": "A bean diary",
          "minutes": 45,
          "setting": "outdoors",               // outdoors | indoors | both
          "when": "Any time of year",          // or a condition that holds anywhere: "When trees are in leaf", "After rain"
          "strand": "lives",                   // noticing | kinds | lives | webs | seasons | people
          "objective": "Pupils can … (one sentence, observable)",
          "vocabulary": ["germinate", "seedling"],   // 2 to 6
          "materials": ["…"],                        // what to gather; ordinary school things
          "prep": "One or two sentences on what to do beforehand. Optional.",
          "steps": [                                 // 4 to 6, in order; minutes add up to the lesson's
            { "title": "Gather", "minutes": 5, "text": "What the teacher does and says, and what pupils do." }
          ],
          "method": "journal-page",            // the main observation method, an id from methods.json
          "near": ["plants"],                  // 0 to 2 groups to list from the records around the school (see below)
          "library": [                         // 1 to 3 links into the library
            { "href": "/herbarium", "label": "Herbarium", "why": "One sentence on what to do there." }
          ],
          "record": "What goes into the class journal from this lesson.",
          "check": ["What to look and listen for to know pupils have got it."],   // 2 to 3
          "extend": "One idea for going further or taking it home. Optional.",
          "adapt": "How to run it with no green space, in bad weather, or for a pupil who cannot go outside or kneel.",
          "safety": ["Only cautions specific to this lesson."],                  // may be empty
          "standards": { "ngss": ["3-LS1-1"] }                                   // may be empty; see below
        }
      ]
    }
  ]
}
```

## Rules for writing lessons

**It must work anywhere on Earth.** Never assume a hemisphere, a climate, a month or a named species. Do not write
"in autumn" or "when the robins arrive"; write "when leaves are falling" or "when the first migrants are reported".
The lesson page lists the species actually recorded around each school (the `near` field), so say "the birds listed for
your school" and let the place supply the names. A named species may appear only as a worked example from the library's
own sheets (`/species/<slug>`), and the text must say it is an example.

**`near` groups:** `birds`, `mammals`, `reptiles`, `amphibians`, `fishes`, `insects`, `minibeasts` (insects, spiders, snails, woodlice, worms and the rest), `butterflies`, `dragonflies`,
`arachnids`, `molluscs`, `plants`, `trees`, `fungi`.

**`library` links** may point only to: `/atlas`, `/wheel`, `/bestiary`, `/aviary`, `/aquarium`, `/herbarium`,
`/apothecary`, `/shelves`, `/shelves/<id>`, `/grow`, `/identify`, `/catalogue`, `/plates`, `/herball`, `/checklists`,
`/search`, `/species/<slug>`, `/school/toolkit`, `/me/journal`, `/me/birding/outing`, `/me/garden`, `/me/map`,
`/me/collection`. Shelf ids are in `src/lib/shelves.ts`; species slugs are the `slug` values in `data/codex.built.json`.
The validator rejects anything else.

**Observation comes first.** Every unit has at least two lessons that go outside. A lesson starts from something pupils
see, hear or measure for themselves; sources come second. Use the methods in `methods.json` and scale them to the age
band in `framework.json` (session length, how much writing, how much independence).

**Safety and care, always:**
- Nothing found outdoors is tasted. No lesson involves eating wild plants or fungi, or preparing any remedy.
- Fungi are looked at and photographed, not handled by young children; hands are washed after any outdoor session.
- Animals are watched where they are. Small invertebrates may be held briefly in a pot and are returned where found.
  No lesson handles birds, mammals, reptiles, amphibians or their nests and eggs.
- Collect only what has fallen. Nothing is picked from a living plant unless it is a common plant the school grows.
- Water, roads, heights and tools need the school's own risk assessment; say so in `safety` when a lesson goes near them.
- Photographs are of organisms only, never of pupils. No lesson asks a child to create an account or to share where
  they live. Records are kept in the class journal by the teacher.

**Standards.** `standards.ngss` lists Next Generation Science Standards performance expectations (for example
`2-LS4-1`, `MS-LS2-4`, `HS-LS2-2`) only where the lesson genuinely works towards that expectation. Check every code
against nextgenscience.org; do not cite from memory. Leave the list empty rather than stretch a match. The curriculum is
organised by age so that schools elsewhere can map it to their own national curriculum.

**Voice.** Plain British English, written for a busy teacher. Short sentences. Say what to do. No exclamation marks,
no "fun", "exciting" or "amazing", no rhetorical questions to the teacher. Children's words are for the unit `question`
and for what the teacher says aloud.
