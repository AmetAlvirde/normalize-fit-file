# Parent issue #04 — Vendor adapter seam

Cycle: `01-foundations` · Ships as: `1.3.0` (additive minor) · ADR: ADR-0001.

> Note (2026-05-07): the two sub-issues under this parent were originally
> numbered `#05` and `#06`. They have been renumbered in-place to `#04a` and
> `#04b` to keep sub-issues nested under their parent's number; cycle parent
> numbering resumes at `#5` for the next parent issue. References below
> follow the new scheme.

Companion sub-PRD: [`sub-prd.md`](./sub-prd.md).

## Acceptance criteria

- [x] A new internal module exposes:
  - `Extracted` — vendor-agnostic intermediate bundle type
  - `Pass` — `(rows) => rows` row-key transformation type
  - `applyPasses(rows, passes)` — runs an ordered pass list once
  - `assembleNormalized(extracted)` — builds `NormalizedFitData`
- [x] None of the new types are exported from `src/index.ts`.
- [x] `normalizeFFP` reads as `parse → extract → assemble`. Its
  per-adapter `Pass[]` is declared as a `const` next to the FFP extractor.
- [x] `normalizeGarmin` reads the same way, with `passes = []`. _(sub-issue #04b)_
- [x] All current tests under `src/**/*.test.ts` pass **unchanged**, with
  no weakened assertions. Bun smoke test (`parse-ffp.smoke.test.ts`) still
  honors `FIT_SMOKE_FIXTURE`.
- [x] New tests added at the seam: `assembleNormalized` against fixture
  `Extracted` bundles; `applyPasses` ordering and pass-through-on-empty.
- [x] Combined LOC of `src/parse-ffp.ts` + `src/parse-garmin.ts` decreases
  versus the pre-parent baseline. _(pre-#04: 118 + 101 = 219 LOC; after #04b:
  61 + 49 = 110 LOC; net −109)_
- [x] `context/adr/0001-vendor-adapter-seam.md` written and indexed.
- [x] `tsc --noEmit` passes; package builds with `tsup` unchanged.

## Implementation approach

Vertical slices, in dependency order. Only the next slice is decomposed in
detail; later slices are written after the prior one lands so their
interface design reflects code that exists, not code that is speculated.

1. **Sub-issue #04a — Establish the seam via FFP.** ✅ Done. See
   [`04a-establish-vendor-seam-via-ffp/sub-issue.md`](./04a-establish-vendor-seam-via-ffp/sub-issue.md)
   and [`04a-establish-vendor-seam-via-ffp/aar.md`](./04a-establish-vendor-seam-via-ffp/aar.md).
   Lands the new internal module (`Extracted`, `Pass`, `applyPasses`,
   `assembleNormalized`); rewires `normalizeFFP` through the seam;
   commits ADR-0001. `normalizeGarmin` is left untouched.

2. **Sub-issue #04b — Migrate Garmin through the seam.** ✅ Done. See
   [`04b-migrate-garmin-through-seam/sub-issue.md`](./04b-migrate-garmin-through-seam/sub-issue.md)
   and [`04b-migrate-garmin-through-seam/aar.md`](./04b-migrate-garmin-through-seam/aar.md).
   Routes `normalizeGarmin` through the assembler with an empty pass
   list. Closes parent #04 and unlocks the `1.3.0` tag.

The package is publishable and tests pass after each sub-issue. Release
`1.3.0` is tagged after the Garmin migration lands, not after #04a alone.

## Dependencies

- **None upstream.** Independent of P3 (compare) and P4 (CLI).
- **Internal:** existing modules `ffp-garmin-field-names.ts`,
  `ffp-stryd-second-pass.ts`, `normalize.ts` are imported, not modified.

## Flags

- [x] **Behavior preservation is load-bearing.** Resolved in sub-issue #04a.
  The assembler uses optional `activities` and `rootName` fields on `Extracted`
  to carry both fallback paths without collapsing them. FFP smoke test passed
  against a real `.fit` fixture with no behavioral change. No ADR amendment
  needed.
- [x] **Smoke test boundary.** Resolved in sub-issue #04a. `parseFitBuffer`
  and `normalizeFFP` signatures unchanged; both smoke tests pass with the real
  fixture.
- [x] **Open questions — assembler test placement.** Resolved in sub-issue #04a.
  Placed in new `src/normalize-shape.test.ts` (10 tests covering `applyPasses`
  and `assembleNormalized` via plain `Extracted` object literals).

## Flag — [#04a → #04b] `Extracted.software` type may need revisiting ✅ Resolved in #04b

`Extracted.software` is typed as a single object (`Record<string, unknown> |
undefined`) to match FFP's shape. Garmin's `softwareMesgs` is an array. When
#04b migrates Garmin through the seam it must confirm which behavior today's
`normalizeGarmin` actually produces for multiple software rows, then decide:

- Take `softwareMesgs[0]` → keep `software` as a single object, no assembler
  change.
- Surface all rows → widen `software` to an array, update `assembleNormalized`,
  and amend ADR-0001.

Files to review:
- `src/parse-garmin.ts` (current `softwareMesgs` handling)
- `src/normalize-shape.ts` (`Extracted.software` declaration)
- `context/adr/0001-vendor-adapter-seam.md`

(See #04a AAR for full context)
