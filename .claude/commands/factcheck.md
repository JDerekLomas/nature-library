---
description: Send the naturalist through the next batches of the library (research, independent second check, apply what survives)
argument-hint: "[codex|remedy|condition|lesson|method] [number of batches]"
---

Fact-check the next part of the Nature Library with the naturalist agent. Arguments: `$ARGUMENTS` (kind of record, then how many batches; default `remedy 2`). The method is described in the README under "Fact-checking"; the agent's own instructions are in `.claude/agents/naturalist.md`.

1. Run `node scripts/audit/ledger.mjs status`. If `data/factcheck/audit/names.json` or `sources.json` is missing, or records have been added since they were made, run `node scripts/audit/names.mjs`, `node scripts/audit/sources.mjs` and `node scripts/audit/consistency.mjs` first (they resume from what they have).
2. Hand out the batches: `node scripts/audit/ledger.mjs next --kind <kind> --count <n> --n <size>`, with 16 records to a batch for the codex, 6 for remedies (they carry up to 60 statements and a dozen sources each), 35 for conditions, 12 for lessons and methods. Add `--top` to take the riskiest records first.
3. For each batch start one `naturalist` agent in research mode, all in the same message so they run together. Tell it only: research mode, the packet path, and the working directory. Do not tell it what you expect it to find.
4. When a research agent finishes, read its summary, confirm its findings file parses, then start a second `naturalist` agent in verify mode on that findings file. It must be a new agent, never the one that did the research, and must not be given the first agent's summary.
5. When the verification is written, run `node scripts/audit/ledger.mjs apply <batch> --dry`, read the report, then run it without `--dry`. Read the diff of the data files before going on: you are the last reader before publication. Deal by hand with what the report lists under `editor` (renames), `removals` and `conflicts`.
6. When all batches are applied, rebuild (`npm run data`, `node scripts/build-apothecary.mjs`, `node scripts/build-school.mjs`), run `node scripts/audit/consistency.mjs` again, and report: records checked, changes made by severity, changes the second check rejected, spot-checks failed, open items, and `ledger.mjs status`.

Do not commit, push or deploy unless asked. Report plainly anything that was not reached or could not be verified.
