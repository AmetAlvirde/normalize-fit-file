# Parent issue #04 — Vendor adapter seam

Cycle: `01-foundations` · Ships as: `1.3.0` (additive minor) · ADR: ADR-0001.

Companion sub-PRD: [`sub-prd.md`](./sub-prd.md).

## Acceptance criteria

- [ ] A new internal module exposes:
  - `Extracted` — vendor-agnostic intermediate bundle type
  - `Pass` — `(rows) => rows` row-key transformation type
  - `applyPasses(rows, passes)` — runs an ordered pass list once
  - `assembleNormalized(extracted)` — builds `NormalizedFitData`
- [ ] None of the new types are exported from `src/index.ts`.
- [ ] `normalizeFFP` reads as `parse → extract → assemble`. Its
  per-adapter `Pass[]` is declared as a `const` next to the FFP extractor.
- [ ] `normalizeGarmin` reads the same way, with `passes = []`.
- [ ] All current tests under `src/**/*.test.ts` pass **unchanged**, with
  no weakened assertions. Bun smoke test (`parse-ffp.smoke.test.ts`) still
  honors `FIT_SMOKE_FIXTURE`.
- [ ] New tests added at the seam: `assembleNormalized` against fixture
  `Extracted` bundles; `applyPasses` ordering and pass-through-on-empty.
- [ ] Combined LOC of `src/parse-ffp.ts` + `src/parse-garmin.ts` decreases
  versus the pre-parent baseline (a success metric from the cycle PRD).
- [ ] `context/adr/0001-vendor-adapter-seam.md` written and indexed.
- [ ] `tsc --noEmit` passes; package builds with `tsup` unchanged.

## Implementation approach

Vertical slices, in dependency order. Only the next slice is decomposed in
detail; later slices are written after the prior one lands so their
interface design reflects code that exists, not code that is speculated.

1. **Sub-issue #05 — Establish the seam via FFP.** See
   [`05-establish-vendor-seam-via-ffp/sub-issue.md`](./05-establish-vendor-seam-via-ffp/sub-issue.md).
   Lands the new internal module (`Extracted`, `Pass`, `applyPasses`,
   `assembleNormalized`); rewires `normalizeFFP` through the seam;
   commits ADR-0001. `normalizeGarmin` is left untouched.

2. **Next slice (number assigned at decomposition time) — Migrate Garmin
   through the seam.** Routes `normalizeGarmin` through the assembler with
   an empty pass list. Closes parent #04 and unlocks the `1.3.0` tag.
   **Not decomposed yet** — written after #05 lands, when the assembler's
   real interface is visible.

The package is publishable and tests pass after each sub-issue. Release
`1.3.0` is tagged after the Garmin migration lands, not after #05 alone.

## Dependencies

- **None upstream.** Independent of P3 (compare) and P4 (CLI).
- **Internal:** existing modules `ffp-garmin-field-names.ts`,
  `ffp-stryd-second-pass.ts`, `normalize.ts` are imported, not modified.

## Flags

- **Behavior preservation is load-bearing.** The metadata-merge fallback
  chains in `normalizeFFP` and `normalizeGarmin` differ today (FFP uses
  `root.name` and `file0.timeCreated` fallbacks; Garmin uses `activity0.name`
  and `activity0.timestamp`). The assembler must handle both source sets
  faithfully. If unification turns out to require a behavioral change,
  raise it before proceeding — that decision belongs in an ADR amendment,
  not in implementation drift.
- **Smoke test boundary.** `parse-ffp.smoke.test.ts` is gated by an env var
  pointing to a real `.fit` file. Refactor must not change its public
  contract; if behavior shifts on real input, surface it before merging.
- **Open questions inherited from cycle PRD** — assembler test placement
  is `RESOLVE THROUGH IMPLEMENTATION` and falls under sub-issue #05.
