# Review: remap to late-added condition ids (2026-10-24)

Reorganisation only: no new claims, no new research. Summaries, evidence grades and sources of remapped uses are unchanged (one mapping remark removed from wormwood). Validated with `STRICT=1 node scripts/build-apothecary.mjs` (no problems; 1037 remedies).

## Uses remapped (62)
- gossypium-hirsutum (use 3): fertility → contraception  [wave1-4.json]
- dioscorea-mexicana (use 0): fertility → contraception  [wave2-4.json]
- drimia-maritima (use 1): bronchitis → copd  [wave2-15.json]
- ophiocordyceps-sinensis (use 1): bronchitis → copd  [wave2-2.json]
- ginkgo-biloba (use 1): memory → dementia  [wave1-3.json]
- curcuma-longa (use 5): memory → dementia  [wave1-7.json]
- lavandula-stoechas (use 2): memory → dementia  [wave2-10.json]
- myrtus-communis (use 5): memory → dementia  [wave2-13.json]
- leucojum-aestivum (use 0): memory → dementia  [wave2-16.json]
- uncaria-rhynchophylla (use 1): anxiety → dementia  [wave2-2.json]
- galanthus-woronowii (use 0): memory → dementia  [wave2-2.json]
- paeonia-lactiflora (use 5): memory → dementia  [wave2-2.json]
- huperzia-serrata (use 0): memory → dementia  [wave2-6.json]
- narcissus-pseudonarcissus (use 0): memory → dementia  [wave2-9.json]
- cissus-quadrangularis (use 0): pain → fracture  [wave2-17.json]
- calotropis-gigantea (use 0): pain → fracture  [wave2-22.json]
- drynaria-fortunei (use 1): bruises → fracture  [wave2-25.json]
- epimedium-brevicornu (use 1): menopause → osteoporosis  [wave2-3.json]
- cullen-corylifolium (use 1): arthritis → osteoporosis  [wave2-7.json]
- achyranthes-bidentata (use 4): tonic → osteoporosis  [wave2-14.json]
- cornus-officinalis (use 3): blood-loss → heavy-periods  [wave2-7.json]
- azadirachta-indica (use 2): viral → hiv  [wave1-4.json]
- homalanthus-nutans (use 1): viral → hiv  [wave2-13.json]
- lessertia-frutescens (use 0): viral → hiv  [wave2-8.json]
- trichosanthes-kirilowii (use 1): viral → hiv  [wave2-8.json]
- artemisia-absinthium (use 2): ibs → ibd  [wave1-1.json]
- boswellia-serrata (use 2): diarrhoea → ibd  [wave2-3.json]
- gossypium-hirsutum (use 0): menstrual-pain → irregular-periods  [wave1-4.json]
- ruta-graveolens (use 0): menstrual-pain → irregular-periods  [wave2-14.json]
- commiphora-wightii (use 4): menstrual-pain → irregular-periods  [wave2-3.json]
- hydnocarpus-pentandrus (use 0): infection → leprosy  [wave2-8.json]
- cucurbita-pepo (use 1): uti → overactive-bladder  [wave2-5.json]
- asparagus-racemosus (use 2): fertility → pcos  [wave2-5.json]
- senegalia-senegal (use 3): anaemia → sickle-cell  [wave2-11.json]
- zanthoxylum-zanthoxyloides (use 0): anaemia → sickle-cell  [wave2-15.json]
- boerhavia-diffusa (use 3): cough → tuberculosis  [wave2-14.json]
- laricifomes-officinalis (use 1): cough → tuberculosis  [wave2-6.json]
- artemisia-afra (use 4): infection → tuberculosis  [wave2-6.json]
- warburgia-ugandensis (use 0): cough → tuberculosis  [wave2-10.json]
- vachellia-nilotica (use 2): infection → vaginal-health  [wave2-11.json]
- hippophae-rhamnoides (use 3): menopause → vaginal-health  [wave2-15.json]
- schinus-terebinthifolia (use 0): infection → vaginal-health  [wave2-20.json]
- pseudowintera-colorata (use 1): infection → vaginal-health  [wave2-26.json]
- saraca-asoca (use 2): infection → vaginal-health  [wave2-6.json]
- ficus-carica (use 1): viral → warts  [wave1-4.json]
- camellia-sinensis (use 0): viral → warts  [wave1-6.json]
- santalum-album (use 0): viral → warts  [wave2-11.json]
- coix-lacryma-jobi (use 0): viral → warts  [wave2-12.json]
- thuja-occidentalis (use 4): parasites-skin → warts  [wave2-13.json]
- lytta-vesicatoria (use 0): viral → warts  [wave2-16.json]
- sinopodophyllum-hexandrum (use 1): viral → warts  [wave2-3.json]
- podophyllum-peltatum (use 1): viral → warts  [wave2-4.json]
- stellaria-media (use 0): eczema → itch  [wave2-21.json]
- xylopia-aethiopica (use 3): labour → pregnancy  [wave2-10.json]
- boesenbergia-rotunda (use 5): tonic → pregnancy  [wave2-24.json]
- viburnum-prunifolium (use 1): labour → pregnancy  [wave2-7.json]
- artemisia-argyi (use 0): labour → pregnancy  [wave2-8.json]
- gloriosa-superba (use 4): poisoning → snakebite  [wave2-10.json]
- commiphora-africana (use 1): poisoning → snakebite  [wave2-18.json]
- polygala-senega (use 3): poisoning → snakebite  [wave2-5.json]
- aristolochia-clematitis (use 2): poisoning → snakebite  [wave2-7.json]
- calotropis-gigantea (use 1): insect-bites → snakebite  [wave2-22.json]

## Uses split (2): one part of a mixed summary moved to its own use, wording and sources copied from the original
- woodfordia-fruticosa: split use 3 (menstrual-pain) → new use vaginal-health (traditional, sources [0, 1])  [wave2-24.json]
- ficus-deltoidea: split use 2 (irregular-periods) → new use pregnancy (traditional, sources [1, 3])  [wave2-28.json]

## Moved from regulatory.notes into uses (11)
- angelica-archangelica: moved from notes → overactive-bladder (limited, sources [0, 1])  [wave2-10.json]
- ligustrum-lucidum: moved from notes → osteoporosis (limited, sources [1])  [wave2-10.json]
- arctium-lappa: moved from notes → pcos (limited, sources [4])  [wave2-10.json]
- dipsacus-asper: moved from notes → pregnancy (limited, sources [3])  [wave2-11.json]
- saussurea-involucrata: moved from notes → altitude-sickness (limited, sources [6])  [wave2-15.json]
- potentilla-erecta: moved from notes → ibd (limited, sources [1])  [wave2-16.json]
- agaricus-subrufescens: moved from notes → ibd (limited, sources [7])  [wave2-18.json]
- trichosanthes-kirilowii: moved from notes → pregnancy (limited, sources [6, 7])  [wave2-8.json]
- equus-asinus: moved from notes → osteoporosis (limited, sources [5])  [wave2-9.json]
- tripterygium-wilfordii: moved from notes → kidney (limited, sources [8])  [wave2-5.json]
- butea-monosperma: moved from notes → vaginal-health (traditional, sources [5])  [wave2-24.json]

## Systems added (17)
- curcuma-longa: systems + mind
- myrtus-communis: systems + mind
- paeonia-lactiflora: systems + mind
- commiphora-wightii: systems + reproductive
- asparagus-racemosus: systems + endocrine
- senegalia-senegal: systems + whole-body
- zanthoxylum-zanthoxyloides: systems + whole-body
- boerhavia-diffusa: systems + respiratory
- gloriosa-superba: systems + whole-body
- commiphora-africana: systems + whole-body
- polygala-senega: systems + whole-body
- aristolochia-clematitis: systems + whole-body
- calotropis-gigantea: systems + whole-body
- arctium-lappa: systems + endocrine
- saussurea-involucrata: systems + respiratory
- equus-asinus: systems + musculoskeletal
- tripterygium-wilfordii: systems + urinary

## Notes remarks edited (29): false "no condition id" remarks removed or reworded
- warburgia-ugandensis: notes remark edited (“Tuberculosis uses are filed under cough because the condition list has no tuberculosis entry.” → “(removed)”)
- embelia-ribes: notes remark edited (“Traditional contraceptive use has no matching condition id.” → “Traditional contraceptive use is also recorded.”)
- lavandula-stoechas: notes remark edited (“Unani uses for epilepsy have no matching condition id.” → “Unani medicine also uses it for epilepsy.”)
- xylopia-aethiopica: notes remark edited (“Traditional use for amenorrhoea and uterine fibroids has no matching condition id.” → “Traditional uses also include amenorrhoea and uterine fibroids.”)
- senegalia-senegal: notes remark edited (“Sickle cell findings are mapped to 'anaemia'; a more specific id (e.g. sickle-cell) does not exist.” → “(removed)”)
- vachellia-nilotica: notes remark edited (“Bacterial vaginosis was mapped to the general 'infection' id.” → “(removed)”)
- coix-lacryma-jobi: notes remark edited (“No condition id exists for warts, so the wart use is filed under 'viral'.” → “(removed)”)
- achyranthes-bidentata: notes remark edited (“Osteoporosis has no condition id in this library and is recorded here under 'tonic'.” → “(removed)”)
- ruta-graveolens: notes remark edited (“This library has no condition id for amenorrhoea; the Persian and Chinese uses are recorded under menstrual-pain.” → “(removed)”)
- zanthoxylum-zanthoxyloides: notes remark edited (“The sickle-cell use is filed under 'anaemia' for lack of a sickle-cell condition id.” → “(removed)”)
- saposhnikovia-divaricata: notes remark edited (“has no matching condition id, so it is recorded here.” → “is recorded here.”)
- lytta-vesicatoria: notes remark edited (“Molluscum and warts have no dedicated condition id, so the approved use is filed under 'viral'.” → “(removed)”)
- leucojum-aestivum: notes remark edited (“Condition id 'dementia' is missing; mapped to 'memory'.” → “(removed)”)
- cissus-quadrangularis: notes remark edited (“Fracture healing, its main traditional use, has no condition id ('fracture' is missing); the trials are filed under pain, the outcome they most often measured.” → “(removed)”)
- mesua-ferrea: notes remark edited (“so it is not listed here; ulcerative colitis has no condition id.” → “so it is not listed here.”)
- erythroxylum-novogranatense: notes remark edited (“'Altitude sickness', a traditional use, has no condition id.” → “'Altitude sickness' is a traditional use.”)
- barringtonia-asiatica: notes remark edited (“Uses with no matching condition id: fractures” → “Other recorded uses: fractures”)
- descurainia-sophia: notes remark edited (“Uses with no matching condition id: neonatal jaundice” → “Other recorded uses: neonatal jaundice”)
- euryale-ferox: notes remark edited (“Its traditional uses for seminal emission (spermatorrhoea) and leucorrhoea have no matching condition id.” → “Its traditional uses also include seminal emission (spermatorrhoea), which has no matching condition id, and leucorrhoea.”)
- lepidium-sativum: notes remark edited (“untested in people), but there is no matching condition id (fracture), so it is not listed as a use.” → “untested in people).”)
- drynaria-fortunei: notes remark edited (“Fracture healing has no condition id (would need 'fracture').” → “(removed)”)
- lessertia-frutescens: notes remark edited (“There is no condition id for HIV itself; the HIV trial is filed under 'viral'.” → “(removed)”)
- bryophyllum-pinnatum: notes remark edited (“an uncontrolled nocturia study of 49 women) have no matching condition id.” → “an uncontrolled nocturia study of 49 women) have also been studied.”)
- hydnocarpus-pentandrus: notes remark edited (“Leprosy is mapped to the general 'infection' condition; a specific leprosy id does not exist.” → “(removed)”)
- cuscuta-chinensis: notes remark edited (“TCM uses with no matching condition id: frequent urination” → “Other TCM uses: frequent urination”)
- leonurus-japonicus: notes remark edited (“Uses for irregular menstruation and postpartum lochia have no matching condition id.” → “Uses also include irregular menstruation and postpartum lochia.”)
- artemisia-argyi: notes remark edited (“Breech-presentation evidence is filed under 'labour', the closest available condition id.” → “(removed)”)
- woodfordia-fruticosa: notes remark edited (“Uses with no matching condition id: leucorrhoea, and its role as the ferment in arishtas.” → “Use with no matching condition id: its role as the ferment in arishtas.”)
- ficus-deltoidea: notes remark edited (“Post-natal recovery, a major traditional use, is not listed separately among the uses above.” → “(removed)”)
- artemisia-absinthium (use 2): removed mapping remark from summary

## Left alone (fit unclear or no identifiable source)
Mixed summaries, where the new condition is only one item in a list, were left under their current id. These include most "X, Y and tuberculosis/epilepsy/snakebite/leprosy" folk-use lists, the headache-and-dizziness pairs (chrysanthemum, gastrodia, vitex-negundo, paeonia, uncaria), and the dysmenorrhoea-and-amenorrhoea pairs filed under menstrual-pain (cyperus, angelica-sinensis, carthamus, salvia-miltiorrhiza, leonurus, typha, actaea-racemosa, levisticum and others). Judgement calls worth a look:
- erythroxylum-coca use 1 (fatigue): mixes hunger, tiredness and altitude sickness; could go to altitude-sickness.
- ginkgo-biloba use 0, salvia-officinalis 4, hericium 0, melissa 5, acorus-calamus 0, longan 1: mix memory/MCI with Alzheimer's; kept under memory.
- hypoxis-hemerocallidea use 0 (immune; HIV data) and lessertia use 3 (HIV wasting, tonic): kept.
- eucalyptus-globulus 1 (acute bronchitis and COPD trials), ophiopogon 0 (cough in COPD): kept.
- astragalus 4 (oedema; CKD Cochrane), rehmannia 0 (diabetic kidney disease), wolfiporia 0 (oedema and nephrosis): kept.
- bryophyllum-pinnatum use 0 (preterm contractions): kept under labour. claviceps 0 and leonurus 0 (postpartum haemorrhage): kept under blood-loss.
- echinacea-angustifolia 3, paris-polyphylla 2, ruta-graveolens 5, alstonia-boonei 6, erythrophleum 1 ("venom intoxication"): mixed snake/insect/other venoms; kept.
- comfrey 4, artocarpus 3, dipsacus 2, bellis 1, bergenia 3: wounds/bruises together with fractures; kept.
- Notes left in place (only the false "no id" wording was changed), because the notes cite no source that can be identified with confidence: embelia-ribes (contraception), lavandula-stoechas (epilepsy), xylopia-aethiopica (amenorrhoea), saposhnikovia (itchy rashes), erythroxylum-novogranatense (altitude sickness), barringtonia-asiatica (fractures; two possible French Polynesia sources), descurainia-sophia (urticaria), euryale-ferox (leucorrhoea), lepidium-sativum (fracture healing), bryophyllum-pinnatum (overactive bladder pilot RCT), cuscuta-chinensis (frequent urination, threatened miscarriage), leonurus-japonicus (postpartum lochia), dipsacus-asper (osteoporosis/fractures).
- mesua-ferrea: the note said only "ulcerative colitis has no condition id" (no wording to move). Source 3 (Patel 2010, 43 UC patients) is already listed and could support an ibd use after reading it.
- lawsonia-inermis (cervicitis suppository trial) and scrophularia-nodosa (scrofula): no new id fits cleanly; left in notes.
- tripterygium-wilfordii kidney: moved although the note did not say it was parked for a missing id; flagged for review.
