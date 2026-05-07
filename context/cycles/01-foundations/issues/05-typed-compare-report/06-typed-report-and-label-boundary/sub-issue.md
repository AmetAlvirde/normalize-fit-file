# Sub-issue #6 — Typed report and label boundary

Parent: [#5 Typed compare report](../issue.md) · Cycle: `01-foundations`.

## Description

Introduce the `CompareReport` type and the `applyLabels` boundary inside
the package, and route `runCompareCli`'s output through them. The diff
computation produces a `CompareReport` whose internal property names
are `a` and `b` (and `aOnly`/`bOnly`, `aTypes`/`bTypes`, `<labelA>` →
`a`, `<labelB>` → `b` everywhere a paired value exists today). The
single `applyLabels(report, labelA, labelB)` step transforms this into
the existing user-visible shape.

`compare.ts`'s module carve-up (G6) is **not** part of this slice. The
new type and `applyLabels` live in one new file
(`src/cli/compare-report.ts` is the proposed name; finalizable during
implementation). `compare.ts` continues to drive the run end-to-end and
continues to render the console summary inline — the renderer is
extracted in #7.

ADR-0002 is committed in this slice because the decision (compute on
internal keys, label at the boundary) becomes load-bearing here.

After this slice, `runCompareCli` should read top-to-bottom as
**load → compute → applyLabels → write**, with the report value visible
as a `CompareReport` until the boundary call.

## Dependency classification

| Dependency | Category | Testing strategy |
| --- | --- | --- |
| `src/normalize.ts` (`NormalizedFitData`, `RecordData`, `loadNormalized`, `writeOutput`) | In-process | Existing fixture-driven tests (`compare.test.ts`) act as the regression guard. No new mocking. |
| `src/cli/fit-path.ts` (`parseCompareArgs`) | In-process | Untouched in this slice. |
| `js-yaml`, `node:fs` (via `loadNormalized` / `writeOutput`) | In-process / Irreplaceable | Unchanged. |

No new ports introduced. The `CompareReport` type is structural data,
not a port. There is no second adapter family for the report shape that
would justify port-and-adapter machinery (rule of three).

## Interface design

All new types and functions are **internal** (not exported from
`src/index.ts`).

### Chosen design — Alternative A: nested `{ a, b }` paired values + flat `a`/`b` siblings where the today-shape uses sibling label keys

The mapping rule is mechanical: anywhere today's external shape has a
pair of label-keyed sibling properties (e.g. `<labelA>Only` and
`<labelB>Only` at the same nesting level), the internal report keeps
the *same nesting* and uses `aOnly` / `bOnly`. Anywhere today's external
shape has paired values inside a single row (e.g. scalar mismatches:
`{ key, [labelA]: …, [labelB]: …, reason }`), the internal report uses
`a` / `b` at the same nesting level. Nothing is introduced as a new
`{ a, b }` *object*; the wrapper would change the external shape after
labels are applied.

This is the only mapping that lets `applyLabels` perform a flat
key-rename pass — no structural reshaping — and preserves byte-for-byte
parity with the existing external report.

New module `src/cli/compare-report.ts` (name finalizable during
implementation):

```ts
import type { NormalizedFitData } from "../normalize";

/** Stable internal keys for the two compared sides. Labels apply at the boundary. */
export type CompareReport = {
  generatedAt: string;
  sources: { a: string; b: string };
  floatTolerance: number;
  fieldCoverage: {
    metadata: CoverageRow;
    session: CoverageRow;
    laps: CoverageRow;
    records: CoverageRow;
    deviceInfo: CoverageRow;
  };
  valueAgreement: {
    metadata: { sharedKeys: number; mismatches: ScalarMismatch[] };
    session:  { sharedKeys: number; mismatches: ScalarMismatch[] };
    records:  { comparedIndexPairs: number; sampleMismatches: RecordMismatch[] };
  };
  recordCompleteness: {
    a: SideCompleteness;
    b: SideCompleteness;
    countDelta: number;
    sharedRecordKeys: string[];
    missingFieldRates: { a: Record<string, number>; b: Record<string, number> };
  };
  dataTypeQuality: TypeQualityRow[];
  summary: {
    aMetadataFields: number;
    bMetadataFields: number;
    aRecordFields: number;
    bRecordFields: number;
    typeMismatchesReported: number;
    sessionScalarMismatches: number;
    metadataScalarMismatches: number;
  };
};

export type CoverageRow = { aOnly: string[]; bOnly: string[]; both: number };

export type ScalarMismatch = {
  key: string;
  a: unknown;
  b: unknown;
  reason: string;
};

export type RecordMismatch = {
  index: number;
  field: string;
  a: unknown;
  b: unknown;
  reason: string;
};

export type SideCompleteness = {
  count: number;
  timestampCount: number;
  maxGapSeconds: number;
  medianGapSeconds: number;
};

export type TypeQualityRow = {
  category: "metadata" | "session" | "laps" | "records" | "deviceInfo";
  field: string;
  aTypes: string[];
  bTypes: string[];
  note: string;
};

/** Pure: builds a CompareReport from two normalized files. No label strings touch the result. */
export function buildCompareReport(
  a: NormalizedFitData,
  b: NormalizedFitData,
  sources: { a: string; b: string },
  generatedAt: string
): CompareReport;

/**
 * Single boundary that swaps internal `a`/`b` keys for user-visible labels.
 * Returns the externally-visible shape produced today by `runCompareCli`.
 * No structural reshaping — only key renames.
 */
export function applyLabels(
  report: CompareReport,
  labelA: string,
  labelB: string
): Record<string, unknown>;
```

### Invariants

- `buildCompareReport` is **pure**: same inputs → same `CompareReport`,
  no I/O, no mutation. `generatedAt` is passed in (not read from a clock
  inside the builder) so the function is testable without time stubs.
- `applyLabels` performs **only key renames**. It does not add, remove,
  or reorder properties. It does not transform values. The output's
  property order matches the existing `compare.ts` output's property
  order under JSON serialization, so YAML and JSON outputs remain
  byte-for-byte equivalent to today.
- The label rewrite rules are exhaustively enumerated:
  - `sources.a` / `sources.b` → `sources[labelA]` / `sources[labelB]`.
  - `fieldCoverage.<cat>.aOnly` / `bOnly` → `<labelA>Only` / `<labelB>Only`.
  - `valueAgreement.<cat>.mismatches[*].a` / `b` → `[labelA]` / `[labelB]`
    (sibling fields on the row).
  - `valueAgreement.records.sampleMismatches[*].a` / `b` →
    `[labelA]` / `[labelB]`.
  - `recordCompleteness.a` / `b` → `recordCompleteness[labelA]` /
    `recordCompleteness[labelB]`.
  - `recordCompleteness.missingFieldRates.a` / `b` →
    `missingFieldRates[labelA]` / `missingFieldRates[labelB]`.
  - `dataTypeQuality[*].aTypes` / `bTypes` →
    `<labelA>Types` / `<labelB>Types`.
  - `summary.aMetadataFields` → `<labelA>MetadataFields`, similarly for
    `aRecordFields`, `bMetadataFields`, `bRecordFields`.
  - All other property names are unchanged.

### Error modes

- `buildCompareReport` does not throw on empty arrays or empty
  category objects; it produces a `CompareReport` with the
  corresponding empty / zero values, matching today's behavior.
- `applyLabels` does not validate `labelA` / `labelB` (e.g. for
  collisions). The CLI already constrains labels to filename
  basenames; preserving today's behavior is the goal, not adding new
  validation.

### Alternatives considered

- **Alternative B — Wrap every paired value in `{ a, b }` objects
  inside `CompareReport`** (e.g. `coverage.metadata.only = { a: [...],
  b: [...] }`). Rejected: `applyLabels` would have to *flatten*
  `{ a, b }` into sibling properties to preserve today's external
  shape. That is structural reshaping, not a key rename — it makes
  the boundary do real work and makes byte-for-byte preservation
  harder to audit. Forces every caller of `CompareReport` (today only
  the renderer; possibly more after #7) to dereference one extra
  level for no gain.

- **Alternative C — Drop label keying entirely; report uses `a` / `b`
  externally too.** Rejected: breaking change for the existing
  consumer. The cycle PRD's load-bearing constraint says the external
  report shape is preserved.

### Design-it-twice rationale

A keeps the on-disk shape literally renameable from the in-memory
shape — one structural mapping, audited once in `applyLabels`. B
introduces a structural transform at the boundary that has to be
implemented and tested separately. A wins on locality (the boundary
is "just key renames") and on the strength of its byte-for-byte
preservation guarantee. B is recoverable later if a future caller
genuinely needs the `{ a, b }` wrapper; A is not lost work if we go
to B.

### Open questions resolved through implementation

- **Renderer's information source.** Today the console block reads
  from the (unlabeled, in-memory) `fieldCoverage` and uses `labelA` /
  `labelB` for printing. After this slice the same data is present
  on the `CompareReport`. Implementer's choice: render from the
  internal `CompareReport` plus `(labelA, labelB)`, or render after
  `applyLabels` from the labeled `Record<string, unknown>`. The
  former is preferred because it keeps the renderer label-aware
  rather than label-keyed-property-aware, but both are acceptable
  for #6; the cleaner one is locked in by #7. **Resolve through
  implementation.**

- **Property ordering.** `applyLabels` must produce JSON / YAML output
  whose property order matches today's. The implementer should
  audit this against a fixture and assert serialized equality (after
  zeroing `generatedAt`) in at least one new test. **Resolve through
  implementation.**

## Acceptance criteria

- [ ] New module created exposing `CompareReport` and the helper types
  (`CoverageRow`, `ScalarMismatch`, `RecordMismatch`, `SideCompleteness`,
  `TypeQualityRow`), plus `buildCompareReport` and `applyLabels`.
  Module name finalizable during implementation; `compare-report.ts`
  is the proposed name.
- [ ] None of the new names appear in `src/index.ts`.
- [ ] `src/cli/compare.ts` is rewired:
  - `runCompareCli` reads as `load → buildCompareReport → applyLabels
    → writeOutput`, with no logic between `load` and `buildCompareReport`
    other than `generatedAt`/`sources` plumbing, and no logic between
    `applyLabels` and `writeOutput`.
  - Today's compute helpers (`compareCategoryScalars`,
    `compareRecordArrays`, `analyzeTimestampGaps`, `recordFieldTypes`,
    `unionKeysFromArray`, `collectKeys`, `setDiff`, `interSets`,
    `valuesAgree`, `valueMismatchKind`, `toComparableNumber`,
    `fieldPresenceRates`, `median`) move into `compare-report.ts`
    (or stay in `compare.ts` as private utilities used only by
    `buildCompareReport`, implementer's choice). `fieldCoverageRow`,
    `mapScalarMismatches`, `mapRecordMismatches` are **deleted** —
    their logic is absorbed into `buildCompareReport` (with internal
    `a`/`b` keys) and `applyLabels` (key renames).
  - The console rendering block remains in `compare.ts` for this
    slice. Whether it reads from the internal `CompareReport` plus
    `(labelA, labelB)` or from the labeled output is the
    implementer's call (see open question above).
- [ ] `src/cli/compare.test.ts` passes **unchanged**. No assertion is
  weakened, no fixture is altered.
- [ ] New tests added at the seam (placement: a new
  `src/cli/compare-report.test.ts` is preferred):
  - `buildCompareReport` builds the canonical empty report from two
    empty `NormalizedFitData` inputs.
  - `buildCompareReport` builds the expected typed shape from a small
    synthetic pair (covering metadata, session, laps, records,
    deviceInfo, type-quality, completeness).
  - `applyLabels` produces the expected label-keyed output for a
    fixture `CompareReport` against `("garmin", "ffp")` labels.
  - **Byte-for-byte regression test:** a fixture
    `CompareReport` → `applyLabels(..., "race-garmin", "race-ffp")`
    → `JSON.stringify` produces a literal expected string (committed
    as a fixture). Or equivalently, an existing pair of normalized
    files run through `runCompareCli` produces a JSON file that
    matches a frozen expected output (modulo `generatedAt`).
- [ ] Console output produced by `runCompareCli` is unchanged. Add
  a minimal test that captures stdout for a known input pair and
  asserts the structure (block headings, line counts) — not exact
  formatting of float values. (Or, if the implementer judges it more
  reliable, snapshot the stdout once with `generatedAt` already
  preserved as constant by injection.)
- [ ] `tsc --noEmit` passes.
- [ ] `bun test` passes locally.
- [ ] `context/adr/0002-stable-internal-report-keys.md` written.
- [ ] `context/adr/README.md` updated: ADR-0002 moved from "Planned"
  to "Index".
- [ ] `context/ubiquitous-language.md` updated: add **Internal keys
  (`a`/`b`)** and **Label boundary** under the Comparison section.

## Proposed tests

New file `src/cli/compare-report.test.ts` (or chosen name):

1. `buildCompareReport` — empty inputs produce the canonical empty
   report (zeros, empty arrays, empty `dataTypeQuality`, empty
   `sharedRecordKeys`).
2. `buildCompareReport` — small synthetic pair: two `NormalizedFitData`
   values that differ in metadata `sport`, share session keys with one
   scalar mismatch, have records of different lengths, and have one
   device-info row each. Assert each section of the resulting
   `CompareReport` against literal expected values.
3. `buildCompareReport` — `generatedAt` and `sources` flow through
   from caller arguments unchanged.
4. `applyLabels` — `("a", "b")` input is a no-op for the *naming
   conventions* but still rewrites `aOnly`/`bOnly` → `aOnly`/`bOnly`
   (deterministic; same property names happen to land back). Assert
   the *shape* of the result matches the documented label-rewrite
   rules.
5. `applyLabels` — `("race-garmin", "race-ffp")` produces every key
   from the documented enumeration; deep-equal against a literal
   expected object.
6. **Byte-for-byte regression**: a fixture `CompareReport` →
   `applyLabels` → `JSON.stringify` equals a frozen expected string.
   The fixture lives in `src/cli/compare-report.test.ts` as an
   inline literal (not a separate JSON file — keeps the test
   self-contained).

Existing `src/cli/compare.test.ts` is unchanged.

No new mocks. All tests use plain object literals as inputs.

## Affected artifacts

- **Add** `src/cli/compare-report.ts` (or chosen name) — `CompareReport`
  type + helper types, `buildCompareReport`, `applyLabels`.
- **Add** `src/cli/compare-report.test.ts` (or chosen name) — the new
  seam tests including the byte-for-byte regression fixture.
- **Modify** `src/cli/compare.ts` — rewire `runCompareCli` to
  `load → buildCompareReport → applyLabels → writeOutput`. Remove
  `fieldCoverageRow`, `mapScalarMismatches`, `mapRecordMismatches`.
  Move pure helpers into the new module or keep as private utilities
  used only by `buildCompareReport`. Console rendering stays inline
  (extracted in #7).
- **Add** `context/adr/0002-stable-internal-report-keys.md`.
- **Modify** `context/adr/README.md` — move ADR-0002 from "Planned"
  to "Index".
- **Modify** `context/ubiquitous-language.md` — add `Internal keys
  (a/b)` and `Label boundary` to the Comparison section.
- **Untouched:**
  - `src/cli/compare.test.ts` — passes unchanged.
  - `src/cli/fit-path.ts` — `parseCompareArgs` is untouched in this
    parent.
  - `src/index.ts` — public exports unchanged. No new names exposed.
  - `src/normalize.ts` — unchanged.
  - `src/parse-ffp.ts`, `src/parse-garmin.ts`, `src/normalize-shape.ts`
    — unrelated to this parent.
  - README, CHANGELOG — entries written when parent #5 closes and
    `1.4.0` is tagged.

## Dependencies

- **Upstream:** none. This is the first slice of parent #5.
- **Downstream:** sub-issue #7 (carve-up of `compare.ts`) consumes
  the typed model and the boundary established here.
