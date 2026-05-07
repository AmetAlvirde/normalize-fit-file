# Cycle 01-foundations — High-level PRD

## Focus

Structural seams inside the `normalize-fit-file` package — the vendor adapter
boundary, the compare report's data model, and CLI option parsing — refactored
without changing the package's public API or runtime behavior. This is the
first SDP cycle; SDP scaffolding (`context/`, glossary, ADR index, this PRD)
ships alongside the structural work.

## Intentions

- Make adding a new vendor a small, local change — an extractor plus a
  registration, never an assembly rewrite.
- Treat the compare report as a typed model, not a string-keyed blob.
- Reduce CLI parser duplication so a fourth subcommand is a spec, not a copy.
- Leave consumers (library + CLI) unable to tell, from the outside, that
  anything changed.

## Goals

- **G1.** A single `assembleNormalized(extracted)` builds `NormalizedFitData`.
  Both `normalizeFFP` and `normalizeGarmin` go through it. (Parent P2.)
- **G2.** A `VendorExtractor` shape (function type) that both adapters
  conform to. Kept **internal** — not exported from `src/index.ts`. New
  vendors plug in without editing the assembler. (Parent P2.)
- **G3.** Field-pass ordering becomes data: an ordered `Pass[]` declared
  **per adapter** (FFP has two; Garmin has zero) and applied by the adapter
  before assembly. Replaces six duplicated call sites in `normalizeFFP`.
  (Parent P2; folded from former P5.)
- **G4.** A `CompareReport` type with stable internal keys (`a` / `b`). All
  report computation happens against this model. Kept **internal**. (Parent P3.)
- **G5.** A single `applyLabels(report, labelA, labelB)` step at the
  output boundary produces the user-visible label-keyed shape. (Parent P3.)
- **G6.** `compare.ts` is split so that diff computation, label application,
  and console rendering live in distinct modules. (Parent P3.)
- **G7.** One shared option-spec CLI parser used by `parse-ffp`,
  `parse-garmin`, and `compare`. The two existing parsers collapse into per-
  subcommand specs. (Parent P4.)
- **G8.** ADR-0001 (vendor adapter seam) and ADR-0002 (stable internal report
  keys with labels at the boundary) committed under `context/adr/`.
- **G9.** All existing tests pass. New tests cover the new seams
  (`assembleNormalized`, `CompareReport` shape, `applyLabels`,
  option-spec parser).

## Non-goals

- **No new vendors.** Polar, Coros, Suunto, Wahoo, etc. are out of scope.
- **No new fields or metrics.** Stryd label map stays as-is; no new
  comparison rules (no new gap heuristics, no new type-quality categories).
- **No `developerFields` shape parity.** The future-facing item in
  `docs/followup-key-aliasing.md` is a later cycle.
- **No public API change.** `src/index.ts` exports stay backward-compatible
  in name and behavior. CLI subcommand names, flags, and default paths stay
  identical.
- **No version bump as part of the cycle's planning.** Whether this lands as
  a minor or major release is a release-time decision, not a goal.
- **No build/runtime changes.** Same Node 18+ floor, same tsup config, same
  optional `@garmin/fitsdk` dependency model.

## User stories

- As a maintainer adding a new vendor, I write an extractor that returns raw
  row arrays and first-of objects, then register it. The shared assembler
  produces the normalized shape; I never touch FFP or Garmin code.
- As a maintainer changing the compare report's external shape, I edit the
  typed `CompareReport` and the `applyLabels` boundary. I do not touch
  coverage, type-quality, or completeness helpers.
- As a maintainer adding a CLI subcommand, I declare an option spec
  (positionals, allowed flags, defaults) and reuse the shared parser. I do
  not copy the format/output resolution logic again.
- As a consumer of the library, my code keeps importing the same names from
  `normalize-fit-file` and gets the same return shapes after the cycle ships.
- As a CLI user, my existing scripts (`npx normalize-fit-file parse-ffp …`,
  `compare …`) keep working with the same flags and the same output paths.

## Encounter statements

_None. User stories cover the contact points._

## Constraints and assumptions

- **TypeScript strict mode** stays on; new code must type-check.
- **ESM + CJS** dual publish via tsup is unchanged.
- **Bun + `bun:test`** is the dev/test runtime.
- The package has **one real consumer**, so review-before-publish is the
  release model. No staged rollouts.
- The `compare.ts` external report shape (label-keyed properties such as
  `<labelA>Only`, `<labelA>Types`, scalar mismatch rows with label keys)
  must be preserved byte-for-byte for current fixtures.
- Existing test suite acts as the regression guard: every refactor must keep
  it green without weakening assertions.
- **New types stay internal.** `VendorExtractor`, `Extracted`, `Pass`,
  `CompareReport`, and any helper types introduced this cycle are **not**
  exported from `src/index.ts`. The public surface of the package is
  unchanged. (Resolved 2026-05-06.)
- **Release shape: additive minors per parent.** P2 ships as `1.3.0`,
  P3 as `1.4.0`, P4 as `1.5.0`. Each parent passes the existing test suite
  on its own (G9), so each is independently shippable. Smaller diffs
  simplify consumer-side regression hunting. (Resolved 2026-05-06.)
- **Pass-list location: per-adapter.** Each vendor adapter declares its own
  `Pass[]` next to its extractor. There is no global `DEFAULT_PASSES`
  constant. Today FFP has `[snakeToCamel, strydLabel]`; Garmin has `[]`.
  (Resolved 2026-05-06.)

## Success metrics

- **Public API:** 0 removed or renamed exports in `src/index.ts`. 0 changed
  CLI flag names. 0 changed default output paths.
- **Behavior:** every test in the current suite passes unchanged after the
  cycle. New tests added for new seams.
- **Code shape:** combined LOC of `parse-ffp.ts` + `parse-garmin.ts` decreases
  (assembly extracted). `compare.ts` is no longer a single file > 500 lines.
  CLI option-parsing LOC across `fit-path.ts` + tests decreases.
- **ADRs:** ADR-0001 and ADR-0002 committed and indexed.

## Success signals

- Sketching a hypothetical "add Polar adapter" issue lists one new file and
  zero edits to the assembler.
- Sketching a hypothetical "rename `<label>Only` to `<label>UniqueKeys`"
  issue touches `applyLabels` and one test, not five helpers.
- A future maintainer reading `pitch.md` understands the *why* of the seams
  without re-reading the diff.
- Subsequent cycles open by editing PRDs under `context/cycles/`, not by
  re-deriving project intent from code.

## Open questions

- **RESOLVED 2026-05-07 — `compare.ts` carve-up.** Kept the typed diff
  computation in `src/cli/compare-report.ts`, moved label application to
  `src/cli/compare-labels.ts`, moved console output to
  `src/cli/compare-render.ts`, and left `src/cli/compare.ts` as the thin CLI
  orchestrator.
- **RESOLVED 2026-05-07 — Option-spec shape.** The unified CLI parser uses a
  declarative `ParseSpec` object interpreted by `parseTokens` and
  `resolveFormatAndOutput`. The builder and broader tagged-union alternatives
  were rejected as unnecessary for the current two value-presence kinds.
- **RESOLVED 2026-05-06 — Test placement for the assembler.**
  `assembleNormalized` and `applyPasses` are covered in
  `src/normalize-shape.test.ts` through plain `Extracted` object literals.

_Three `MUST RESOLVE` questions (new-type visibility, release shape,
pass-list location) were resolved on 2026-05-06 and moved into
**Constraints and assumptions** above._
