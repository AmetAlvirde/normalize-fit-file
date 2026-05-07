# Sub-PRD — Parent #5: Typed compare report

> Translated to `issue.md`. This sub-PRD records the product-level intent —
> user stories and dependencies. Update `issue.md` for ongoing technical work.
> Update this file only if the underlying user stories themselves change.

## Scope

This parent owns the **compare report's data model and label boundary**: a
typed `CompareReport` with stable internal keys (`a`/`b`), a single
`applyLabels(report, labelA, labelB)` step at the output boundary that
produces the user-visible label-keyed shape, and the carve-up of
`src/cli/compare.ts` into distinct modules for diff computation, label
application, and console rendering.

It does **not** own the vendor adapter seam (parent #04, done) or the
shared CLI option-spec parser (parent P4, future). It also does not change
the report's externally-visible shape, default output paths, CLI flags,
or any consumer-facing behavior.

## User stories owned by this parent

- **As the maintainer renaming a report property** (e.g. `<labelA>Only` →
  `<labelA>UniqueKeys`), I edit one boundary function — the label
  applier — and one test. I do not hunt five compute helpers
  (`fieldCoverageRow`, `mapScalarMismatches`, `mapRecordMismatches`,
  the inline `summary` builder, the inline `recordCompleteness` builder)
  and rewire each one's label-keyed output.

- **As the maintainer fixing a diff bug** (e.g. wrong scalar mismatch
  detection), I read and edit the compute helper for that category. I am
  not distracted by label-keying logic interleaved with the comparison
  rules.

- **As the maintainer adding a new diff category** (hypothetical — not
  shipped this parent), I add a typed `CompareReport` field and one
  compute helper. The label boundary picks it up via a single rule, not
  per-category special-casing.

- **As the package's one real consumer** reading a generated report,
  every property name and key shape is **byte-for-byte unchanged** from
  the current output. The version bump is `1.4.0` (additive minor); no
  breaking changes.

- **As a future maintainer of the CLI subcommand**, when I rerun
  `normalize-fit-file compare` against the same two inputs after this
  parent ships, I get a JSON/YAML file equal to today's output (modulo
  `generatedAt`). The console summary printed during the run is
  unchanged in format and content.

## Encounter statements (affecting this scope)

- The first encounter with the typed report is reading
  `src/cli/compare.ts` (or its successor module) after this parent
  lands. The compute path should read as a sequence of typed builders
  producing a single `CompareReport`, with no label keys present until
  the final `applyLabels` step. If a future maintainer must ask "where
  do `<label>Only` keys come from?" beyond `applyLabels`, the boundary
  has not paid off.

- The second encounter is writing a new diff or renaming a report
  property. Both should land in one place — a compute helper or
  `applyLabels` respectively — without touching the rest of the
  pipeline.

## Dependencies on other sub-PRDs

- **None upstream.** P3 is independent of the vendor adapter seam (#04)
  and the CLI option-spec parser (future P4). All three parents can ship
  in any order; per the cycle PRD, this one ships as `1.4.0` after #04's
  `1.3.0`.

- **Downstream:** none. Future P4 (CLI option spec) does not depend on
  the report model.

## Domain terms used

All terms are defined in `context/ubiquitous-language.md`:

- Normalized shape / `NormalizedFitData`
- **Compare report / `CompareReport`** — already glossed; this parent
  promotes it from a documentation term to a code-level type.
- **Label** — already glossed; this parent makes "labels apply at the
  output boundary, not during computation" load-bearing.
- Float tolerance

This parent introduces two new terms that should be added to the
glossary during implementation:

- **Internal keys (`a` / `b`)** — the stable property names used inside
  `CompareReport` for the two compared sides, before labels are applied.
- **Label boundary** — the single step (`applyLabels(report, labelA,
  labelB)`) that transforms the internal report into the user-visible
  label-keyed shape. The only place where label strings touch the data.

## Out of scope (explicit)

- **No new diff categories or rules.** No new gap heuristics, no new
  type-quality categories, no new mismatch reasons. Float tolerance
  stays at `0.001`.
- **No new CLI flags or default-path changes.** `parseCompareArgs`
  (currently in `cli/fit-path.ts`) is **not** modified by this parent.
- **No public exports.** `CompareReport`, `applyLabels`, and any helper
  types stay internal — not exported from `src/index.ts`.
- **No external report shape change.** Property names, key order
  guarantees (where they exist today), array contents, and the
  `generatedAt` field are byte-for-byte preserved.
