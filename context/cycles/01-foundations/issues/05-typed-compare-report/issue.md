# Parent issue #5 — Typed compare report

Cycle: `01-foundations` · Ships as: `1.4.0` (additive minor) · ADR: ADR-0002.

Companion sub-PRD: [`sub-prd.md`](./sub-prd.md).

## Acceptance criteria

- [x] A new internal type `CompareReport` carries the full diff using
  stable internal keys (`a` / `b`) — no label strings present anywhere
  inside the type.
- [x] All compare computation produces a `CompareReport`. None of the
  compute helpers receives, references, or builds property names from
  `labelA` / `labelB`.
- [x] A single boundary function `applyLabels(report, labelA, labelB)`
  produces the user-visible label-keyed shape consumed by `writeOutput`.
  This is the only place in the codebase where label strings construct
  property names.
- [x] `src/cli/compare.ts` is split so that diff computation, label
  application, and console rendering live in distinct modules.
  `compare.ts` itself is no longer a single file > 500 lines.
- [x] None of the new types or functions (`CompareReport`,
  `applyLabels`, any helper) are exported from `src/index.ts`.
- [x] **Behavior preservation, byte-for-byte (modulo `generatedAt`).**
  Existing `src/cli/compare.test.ts` passes **unchanged**, with no
  weakened assertions.
- [x] New tests added at the seam: `applyLabels` against fixture
  `CompareReport` values; the typed compute helpers tested directly
  against `NormalizedFitData` fixtures (without the label boundary).
- [x] Console output produced by `runCompareCli` is unchanged in
  format and content.
- [x] `context/adr/0002-stable-internal-report-keys.md` written, the
  ADR index in `context/adr/README.md` updated (move from "Planned" to
  "Index"), and the `Internal keys (a/b)` and `Label boundary` terms
  added to `context/ubiquitous-language.md`.
- [x] `tsc --noEmit` passes; package builds with `tsup` unchanged.

## Implementation approach

Vertical slices, in dependency order. Only the next slice is decomposed
in detail; later slices are written after the prior one lands so their
interface design reflects code that exists, not code that is speculated
(per the cycle's "decompose one slice ahead" practice).

1. **Sub-issue #6 — Typed report and label boundary.** Introduce
   `CompareReport`, refactor compute helpers to produce it (no label
   strings inside computation), add `applyLabels` at the writer
   boundary, commit ADR-0002. Module split into multiple files is
   **not** required by this slice — the new type and the boundary may
   land in a single new module (`src/cli/compare-report.ts` or
   similar, name decided during implementation), with
   `src/cli/compare.ts` rewired to call into it. Console rendering
   continues inline in this slice. See
   [`06-typed-report-and-label-boundary/sub-issue.md`](./06-typed-report-and-label-boundary/sub-issue.md).

2. **Sub-issue #7 — Carve up `compare.ts`.** Split diff computation
   into category-scoped modules (e.g. `compare/coverage.ts`,
   `compare/values.ts`, `compare/types.ts`, `compare/render.ts` —
   exact carve-up resolved through implementation). Extract the
   console renderer into its own function/module. Closes parent #5
   and unlocks tag `1.4.0`.    **Not decomposed yet** — written after
   #6 lands, when the post-typed-model shape of `compare.ts` is
   visible.

The package is publishable and tests pass after each sub-issue. Tag
`1.4.0` is cut after #7 lands, not after #6 alone.

## Dependencies

- **None upstream.** Independent of parent #04 (done) and future P4
  (CLI option spec).
- **Internal:** `src/normalize.ts` (`NormalizedFitData`, `RecordData`,
  `loadNormalized`, `writeOutput`) is imported, not modified.
  `src/cli/fit-path.ts` (`parseCompareArgs`) is imported by the CLI
  entry point, not modified by this parent.

## Flags

- [x] **Behavior preservation is load-bearing.** The package's one real
  consumer reads the JSON/YAML report. Property names, types, and key
  order (where it exists today) must be byte-for-byte unchanged. The
  existing `compare.test.ts` is the regression guard; if any assertion
  needs to change to make a refactor pass, that change must be flagged
  to the user before proceeding. Resolve through implementation.  
  Resolved in sub-issue #6: `compare.test.ts` passed unchanged and
  `applyLabels` has a byte-for-byte JSON string regression test.

- [x] **Console output preservation.** The summary printed by
  `runCompareCli` to stdout has a specific shape (field coverage block,
  value agreement block, record completeness block, type quality
  block). Behavior preservation extends to console output. There is no
  dedicated test for the console block today; #6 should add a minimal
  one (capturing stdout once and asserting structure, not exact bytes
  for `generatedAt`-adjacent values). Resolve through implementation.  
  Resolved in sub-issue #6: stdout is captured and section headings are
  asserted in `src/cli/compare.test.ts`.

- [x] **`CompareReport` shape decision — `a`/`b` as object keys vs.
  positional fields.** Two options: (a) every paired value lives in an
  object `{ a, b }`; (b) paired values live as sibling properties named
  `a` and `b` at the same nesting level (mirroring how today's labels
  are sibling properties). Decide in #6's design-it-twice. ADR-0002
  records the chosen shape. Resolve in #6.  
  Resolved in sub-issue #6: chose sibling internal keys (`a`/`b`) and
  codified in `context/adr/0002-stable-internal-report-keys.md`.

- [x] **Module-name flag for the new type's home.** `compare-report.ts`,
  `compare-types.ts`, or co-locate inside an eventual `compare/`
  directory. Implementer's choice in #6; if #6 lands the type in a
  flat file, #7 may relocate it as part of the carve-up. The naming
  is non-load-bearing.  
  Resolved in sub-issue #6: landed in `src/cli/compare-report.ts`.
