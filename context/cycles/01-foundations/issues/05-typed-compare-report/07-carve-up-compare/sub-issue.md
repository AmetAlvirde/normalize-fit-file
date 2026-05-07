# Sub-issue #7 — Carve up `compare.ts`

Parent: [#5 Typed compare report](../issue.md) · Cycle: `01-foundations`.
Closes parent #5 and unlocks tag `1.4.0`.

## Description

Sub-issue #6 introduced `CompareReport`, `buildCompareReport`, and the
`applyLabels` boundary, but landed all three in a single
`src/cli/compare-report.ts` and left the console renderer inline inside
`src/cli/compare.ts`. Parent #5's structural acceptance criterion —
"diff computation, label application, and console rendering live in
distinct modules" — is the only piece still outstanding.

This slice extracts the renderer out of `compare.ts` and the label
boundary out of `compare-report.ts` into their own files, so each
concern lives in exactly one module:

- `src/cli/compare-report.ts` — diff computation only
  (`CompareReport` type, helper types, `buildCompareReport`, private
  compute helpers).
- `src/cli/compare-labels.ts` — `applyLabels` boundary only.
- `src/cli/compare-render.ts` — console summary renderer only.
- `src/cli/compare.ts` — thin CLI orchestrator
  (`load → buildCompareReport → applyLabels → writeOutput → renderCompareSummary`).

Behavior preservation remains load-bearing: existing tests
(`compare.test.ts`, `compare-report.test.ts`) must pass **unchanged**,
including the byte-for-byte JSON regression and the stdout structure
test added in #6.

After this slice lands and `1.4.0` is tagged, parent #5 is closed.

## Dependency classification

| Dependency | Category | Testing strategy |
| --- | --- | --- |
| `src/normalize.ts` (`loadNormalized`, `writeOutput`, `NormalizedFitData`, `RecordData`) | In-process | Unchanged. Existing `compare.test.ts` end-to-end fixtures act as regression guard. |
| `src/cli/compare-report.ts` (`CompareReport`, `buildCompareReport`) | In-process | Existing seam tests in `compare-report.test.ts` continue to cover this module. |
| `src/cli/compare-labels.ts` (`applyLabels`, new module) | In-process | Existing `applyLabels` tests **move** verbatim from `compare-report.test.ts` to a new `compare-labels.test.ts` (or stay co-located if the implementer prefers a single seam-test file). No assertion changes. |
| `src/cli/compare-render.ts` (renderer, new module) | In-process | Existing stdout-structure assertion in `compare.test.ts` covers this end-to-end. No new direct test required. |
| `src/cli/fit-path.ts` (`parseCompareArgs`) | In-process | Untouched. |
| `js-yaml`, `node:fs` (via `loadNormalized` / `writeOutput`) | In-process / Irreplaceable | Unchanged. |

No new ports, no new adapters. The carve-up is structural; module
boundaries are language-level, not runtime seams.

## Interface design

All new exports remain **internal** (not added to `src/index.ts`).

### Chosen design — Alternative A: three-module flat split

`src/cli/compare-labels.ts`:

```ts
import type { CompareReport } from "./compare-report";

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

`src/cli/compare-render.ts`:

```ts
import type { CompareReport } from "./compare-report";

/**
 * Prints the human-readable comparison summary to stdout.
 * Reads from the internal `CompareReport` plus labels — does **not**
 * read the labeled `Record<string, unknown>` produced by applyLabels,
 * so the renderer stays label-aware rather than label-keyed-property-aware.
 * `outputPath` is rendered verbatim in the trailing "Report written to" line.
 */
export function renderCompareSummary(
  report: CompareReport,
  labels: { a: string; b: string },
  outputPath: string
): void;
```

`src/cli/compare-report.ts` (after the carve-up):

- Exports unchanged: `CompareReport`, `CoverageRow`, `ScalarMismatch`,
  `RecordMismatch`, `SideCompleteness`, `TypeQualityRow`,
  `buildCompareReport`.
- `applyLabels` and its signature **removed** (moved to
  `compare-labels.ts`).
- Private helpers (`collectKeys`, `unionKeysFromArray`, `setDiff`,
  `interSets`, `valuesAgree`, `valueMismatchKind`, `toComparableNumber`,
  `recordFieldTypes`, `analyzeTimestampGaps`, `compareCategoryScalars`,
  `compareRecordArrays`, `median`, `fieldPresenceRates`,
  `fieldCoverageRow`) stay private to this file. They are only used by
  `buildCompareReport`; exporting them now would be speculative surface.

`src/cli/compare.ts` (after the carve-up):

```ts
import { loadNormalized, writeOutput } from "../normalize";
import { applyLabels } from "./compare-labels";
import { buildCompareReport } from "./compare-report";
import { renderCompareSummary } from "./compare-render";
import { parseCompareArgs } from "./fit-path";

export async function runCompareCli(argv: string[]): Promise<void> {
  let args;
  try {
    args = parseCompareArgs(argv);
  } catch (e) {
    /* unchanged usage error path */
  }

  const { labelA, labelB, format, output } = args;

  const dataA = await loadNormalized(args.fileA);
  const dataB = await loadNormalized(args.fileB);
  const report = buildCompareReport(
    dataA, dataB,
    { a: args.fileA, b: args.fileB },
    new Date().toISOString()
  );
  await writeOutput(output, applyLabels(report, labelA, labelB), format);
  renderCompareSummary(report, { a: labelA, b: labelB }, output);
}
```

After the move, `compare.ts` is ~45 lines and reads top-to-bottom as
load → compute → write → render.

### Invariants

- Renderer is **side-effecting only on `console.log`**. It does not
  return a value, does not write files, does not mutate the report.
- Renderer reads only `report` and `labels` — it does not call
  `applyLabels` itself, so the label boundary remains executed exactly
  once (in `runCompareCli`).
- `applyLabels` semantics are byte-identical to the function moved out
  of `compare-report.ts` — the byte-for-byte JSON regression test from
  #6 is the proof.
- The order of console output lines, the wording of headings, the
  number-of-decimal-places formatting on `maxGapSeconds` (`.toFixed(3)`),
  and the comma-separated `sharedRecordKeys` list are all unchanged.
  This is what the existing stdout-structure test in `compare.test.ts`
  guards.
- `compare.ts` no longer constructs property names from labels and no
  longer formats output strings — those concerns belong to
  `applyLabels` and `renderCompareSummary` respectively.

### Error modes

- `renderCompareSummary` does not throw. If the report has empty
  arrays / zero counts, it prints zeros and empty lists (matching
  today's behavior — empty `sharedRecordKeys` prints as the empty
  string after `.join(", ")`).
- `applyLabels` error mode is unchanged from #6 (no validation of
  label collisions).

### Alternatives considered

- **Alternative B — full `compare/` directory with category-scoped
  modules** (`compare/types.ts`, `compare/coverage.ts`,
  `compare/values.ts`, `compare/completeness.ts`,
  `compare/type-quality.ts`, `compare/build.ts`, `compare/labels.ts`,
  `compare/render.ts`). Rejected for this slice: `compare-report.ts`
  is 472 lines with cohesive private helpers used by exactly one
  caller (`buildCompareReport`); pulling them apart by category creates
  shallow modules whose only export is consumed once. Recoverable
  later if a second consumer of one of those helpers appears or if the
  file grows past ~700 lines. Per the cycle's "rule of three", we
  carve by category when there is *demand* for that boundary, not in
  anticipation of it.

- **Alternative C — extract only the renderer; leave `applyLabels` in
  `compare-report.ts`.** Rejected: parent #5 AC explicitly requires
  diff computation, label application, and console rendering in
  **distinct** modules. Two-module split would leave label application
  co-located with diff computation.

### Design-it-twice rationale

A satisfies the parent AC with three small, single-purpose files and
the smallest possible diff to existing tests (one move of `applyLabels`
test cases, no assertion changes). B is the parent issue's hint at
where this *could* go, but locks in eight files where three suffice
today and risks the simplify-on-rule-of-three pattern in reverse. A is
not lost work if B becomes warranted: the `compare-*.ts` flat files
collapse into a `compare/` directory cleanly when the time comes, and
each one already isolates a single concern.

### Open questions resolved through implementation

- **Test file placement for `applyLabels`.** Two reasonable choices:
  (a) move the four `applyLabels`-related cases from
  `compare-report.test.ts` into a new `compare-labels.test.ts`,
  keeping per-module test locality; (b) leave them in
  `compare-report.test.ts` since they exercise a single seam and
  splitting tests adds friction without changing coverage. Either is
  acceptable; the implementer picks. **Resolve through
  implementation.**

- **Whether `compare.ts` should re-export `runCompareCli` only or
  also re-export the new module surface.** Default: re-export
  nothing — the CLI entry point in `src/cli.ts` (or wherever it lives)
  imports `runCompareCli` directly, and the rest of the carve-up is
  internal. **Resolve through implementation** — it is acceptable to
  re-export from `compare.ts` if it simplifies a downstream import,
  but no new names should reach `src/index.ts`.

## Acceptance criteria

- [x] New module `src/cli/compare-labels.ts` exports `applyLabels`
  with the same signature as today's `compare-report.ts` export.
  `applyLabels` is **removed** from `compare-report.ts` (the function
  body is moved verbatim, not duplicated).
- [x] New module `src/cli/compare-render.ts` exports
  `renderCompareSummary(report, labels, outputPath)`. The function
  body is moved verbatim from the inline rendering block in today's
  `runCompareCli`.
- [x] `src/cli/compare.ts` is reduced to the orchestrator: imports
  `buildCompareReport`, `applyLabels`, `renderCompareSummary`, and
  reads `parseCompareArgs → load → buildCompareReport → applyLabels →
  writeOutput → renderCompareSummary` with no logic in between.
- [x] No new names appear in `src/index.ts`. `applyLabels`,
  `renderCompareSummary`, and the helper types remain internal.
- [x] `src/cli/compare.test.ts` passes **unchanged**. The existing
  stdout-structure assertion is the regression guard for the renderer
  move; the JSON / YAML output assertions guard the `applyLabels`
  move.
- [x] `src/cli/compare-report.test.ts`'s `buildCompareReport` test
  cases pass unchanged. The four `applyLabels` cases either (a) stay
  in this file (with the import path updated to `./compare-labels`),
  or (b) move verbatim into a new `compare-labels.test.ts` — no
  assertion is weakened either way. The byte-for-byte JSON regression
  test in particular keeps its literal expected string.
- [x] `tsc --noEmit` passes.
- [x] `bun test` passes locally.
- [ ] **Closure tasks for parent #5 / tag `1.4.0`:**
  - [x] `CHANGELOG.md` entry under `1.4.0` describes the typed compare
    report introduction (additive minor; no consumer-visible behavior
    change).
  - [x] Parent #5's acceptance criteria checklist is fully ticked in
    `context/cycles/01-foundations/issues/05-typed-compare-report/issue.md`.
  - [x] If the cycle PRD or `context/cycles/01-foundations/cycle.md`
    tracks parent-issue status, mark #5 done there too.
  - [ ] Tag `1.4.0` is cut after this slice lands (the tag itself is a
    user action, not part of the diff — flag it on PR description).

## Proposed tests

No new tests are required by this slice. Existing tests cover the
moves:

- `src/cli/compare.test.ts`'s "prints unchanged console summary
  structure" test exercises `renderCompareSummary` end-to-end through
  `runCompareCli` and asserts every section heading.
- `src/cli/compare.test.ts`'s JSON/YAML output assertions exercise
  `applyLabels` end-to-end.
- `src/cli/compare-report.test.ts`'s seam tests (or
  `compare-labels.test.ts` if split) keep direct coverage of the typed
  build and the label rewrite.

If during implementation a regression surfaces in a code path that
isn't currently covered (e.g. some edge of the renderer's number
formatting), add a targeted unit test for `renderCompareSummary` at
that point — but do **not** preemptively duplicate the stdout test.

## Affected artifacts

- **Add** `src/cli/compare-labels.ts` — `applyLabels`, moved verbatim
  from `compare-report.ts`.
- **Add** `src/cli/compare-render.ts` — `renderCompareSummary`,
  carved out of `compare.ts`'s inline rendering block.
- **Add** `src/cli/compare-labels.test.ts` (optional, implementer's
  choice) — receives the four `applyLabels` cases moved from
  `compare-report.test.ts`. If the implementer leaves the cases where
  they are, this file is not created.
- **Modify** `src/cli/compare.ts` — strip out the rendering block,
  add `renderCompareSummary` call after `writeOutput`. End state ~45
  lines.
- **Modify** `src/cli/compare-report.ts` — remove the `applyLabels`
  function. Types and `buildCompareReport` are unchanged; private
  helpers stay private.
- **Modify** `src/cli/compare-report.test.ts` — either update the
  `applyLabels` import path to `./compare-labels`, or remove those
  four cases (if they move into `compare-labels.test.ts`). No
  assertion changes.
- **Modify** `CHANGELOG.md` — `1.4.0` entry for the typed compare
  report (covers both #6 and #7).
- **Modify** `context/cycles/01-foundations/issues/05-typed-compare-report/issue.md`
  — tick remaining parent ACs, note closure.
- **Untouched:**
  - `src/index.ts` — public exports unchanged.
  - `src/normalize.ts`, `src/cli/fit-path.ts` — unchanged.
  - `context/adr/0002-stable-internal-report-keys.md` — closed in #6,
    unchanged here.
  - `context/ubiquitous-language.md` — `Internal keys (a/b)` /
    `Label boundary` entries from #6 still describe the design after
    the carve-up.
  - README — entries written when `1.4.0` is tagged, scope decided
    during implementation.

## Dependencies

- **Upstream:** sub-issue #6 (typed report and label boundary) — landed.
  This slice presupposes `CompareReport`, `buildCompareReport`, and
  `applyLabels` exist with their current signatures.
- **Downstream:** none. This slice closes parent #5; no other parent
  in cycle `01-foundations` waits on this carve-up.
