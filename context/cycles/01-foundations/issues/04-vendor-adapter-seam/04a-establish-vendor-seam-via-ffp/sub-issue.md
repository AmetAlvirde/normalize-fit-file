# Sub-issue #04a — Establish the vendor seam via FFP

Parent: [#04 Vendor adapter seam](../issue.md) · Cycle: `01-foundations`.

## Description

Introduce the shared assembler and the per-adapter pass-list mechanism
inside the package, and route `normalizeFFP` through them. Garmin remains
on its current implementation in this slice — it still passes its tests
because the public contract is unchanged. ADR-0001 is committed with this
slice because the decision becomes load-bearing here.

After this slice, `src/parse-ffp.ts` should read top-to-bottom as
`parse → extract → applyPasses → assemble`, with the FFP pass list visible
as a single `const`.

## Dependency classification

| Dependency | Category | Testing strategy |
| --- | --- | --- |
| `fit-file-parser` (already a hard dep) | Collaborator-owned, in-process JS | Existing fixture-driven tests + bun smoke test against a real `.fit` (gated by `FIT_SMOKE_FIXTURE`). No new mocking. |
| `ffp-garmin-field-names` (Pass 1) | In-process | Test directly through the seam: `applyPasses` with the real pass. |
| `ffp-stryd-second-pass` (Pass 2) | In-process | Same as above. |
| `js-yaml`, `node:fs/promises`, `node:path` | In-process / Irreplaceable | Not touched in this slice. |

No new ports introduced. `Pass` is a function type — a structural
seam, not a port. There is no second adapter family for `Pass` that
would justify port-and-adapter machinery (rule of three).

## Interface design

All new types are **internal** (not exported from `src/index.ts`).

### Chosen design — Alternative A: minimal surface

New module `src/normalize-shape.ts` (name TBD during implementation —
`shape.ts` or `assemble.ts` are also acceptable):

```ts
import type { NormalizedFitData } from "./normalize";

/** A row-key transformation. Pure; idempotent on already-passed rows. */
export type Pass = (
  rows: Record<string, unknown>[]
) => Record<string, unknown>[];

/** Run an ordered pass list once over a row collection. */
export function applyPasses(
  rows: Record<string, unknown>[],
  passes: readonly Pass[]
): Record<string, unknown>[];

/**
 * Vendor-agnostic intermediate bundle. Each field is already
 * pass-applied; the assembler does not transform keys.
 *
 * Optional fields exist where one vendor surfaces a message family the
 * other does not (e.g. Garmin `activities`, FFP `software` /
 * `deviceAuxBattery`). Adapters supply `[]` or `undefined` for absent
 * families.
 */
export type Extracted = {
  sessions: Record<string, unknown>[];
  laps: Record<string, unknown>[];
  records: Record<string, unknown>[];
  fileIds: Record<string, unknown>[];
  devices: Record<string, unknown>[];
  sports: Record<string, unknown>[];
  activities?: Record<string, unknown>[];
  software?: Record<string, unknown> | undefined;
  deviceAuxBattery?: Record<string, unknown>[];
  /**
   * Top-level `name` fallback used by the FFP path
   * (fit-file-parser sometimes exposes it at root).
   */
  rootName?: unknown;
};

/** Build the normalized shape from an Extracted bundle. */
export function assembleNormalized(extracted: Extracted): NormalizedFitData;
```

`VendorExtractor` is **not** introduced as a named type in this slice. The
shape is structural — each adapter exposes a function `(raw) => Extracted`
and applies its own passes. A named type adds nothing today.

### Invariants

- `assembleNormalized` is **pure**: same input → same output, no I/O,
  no mutation of input.
- `applyPasses(rows, [])` returns a **new array** (consistent with each
  pass returning new arrays).
- The assembler reproduces today's metadata-merge order:
  - File IDs and sport always spread.
  - Activities spread only when present (Garmin path).
  - `name` fallback chain: `session?.name ?? activity?.name ?? rootName`.
  - `timestamp` fallback chain:
    `session?.timestamp ?? activity?.timestamp ?? fileId?.timeCreated`.
  - `sport`, `subSport`, `totalTimerTime`, `startTime` from session, with
    sport/subSport falling back to the sport row.

### Error modes

- If `extracted.sessions` is empty, `session` becomes `{}`, matching
  current behavior of both `normalizeFFP` and `normalizeGarmin`.
- The assembler does not throw on empty inputs — it returns a
  fully-typed `NormalizedFitData` with empty arrays / objects.

### Alternatives considered

- **Alternative B — Adapter object with `extract` method and registry.**
  Rejected: adds a wrapper without payoff today (no runtime adapter
  selection; no second consumer requesting registration). Reintroduce only
  if a third adapter lands.
- **Alternative C — Pass list lives outside the adapter, applied between
  extract and assemble by a runner.** Rejected: contradicts the resolved
  constraint (pass list is per-adapter). Each adapter's extract step is
  responsible for returning already-passed rows, keeping cause-and-effect
  local to the adapter file.

### Design-it-twice rationale

A: 1 module, ~40 LOC of new types + helpers, no registry.
B: 1 module + registry layer, ~70 LOC, no second caller.
A wins on locality and testability for the current callers. B is recoverable
later if a registration protocol is needed; A is not lost work if we go to B.

## Acceptance criteria

- [ ] New module created exposing `Pass`, `applyPasses`, `Extracted`,
  `assembleNormalized` (names finalizable during implementation, but the
  responsibilities above are fixed).
- [ ] None of those names appear in `src/index.ts`.
- [ ] `src/parse-ffp.ts` is rewired:
  - `parseFitBuffer` unchanged in name, signature, and behavior.
  - A new local `extractFromFfp(raw): Extracted` applies the FFP
    pass list (`[renameRowArray, renameStrydRowArray]`) to each row
    family before returning.
  - `normalizeFFP(raw)` becomes
    `assembleNormalized(extractFromFfp(raw))` with no logic between them.
- [ ] FFP pass list declared as `const FFP_PASSES: readonly Pass[] = [...]`
  next to the extractor.
- [ ] `src/parse-garmin.ts` is **not modified** in this slice.
- [ ] Current `src/parse-ffp.normalize.test.ts` and
  `src/parse-ffp.smoke.test.ts` pass unchanged. Same for the
  ffp-garmin-field-names and ffp-stryd-second-pass test suites.
- [ ] New unit tests added (placement decided here per the cycle PRD's
  RESOLVE-THROUGH-IMPLEMENTATION question — preferred: a new
  `src/normalize-shape.test.ts`).
- [ ] `tsc --noEmit` passes.
- [ ] `bun test` passes locally.
- [ ] `context/adr/0001-vendor-adapter-seam.md` written; index in
  `context/adr/README.md` updated.

## Proposed tests

New file `src/normalize-shape.test.ts`:

1. `applyPasses` — empty pass list returns a structurally-equal new array;
   single pass is invoked once; two passes are invoked left-to-right; the
   pass receiving `[]` returns `[]`.
2. `assembleNormalized` — empty `Extracted` yields the canonical empty
   shape (`metadata: {}`, `deviceInfo: []`, `session: {}`, `laps: []`,
   `records: []`).
3. `assembleNormalized` — metadata fallback chain: only-session input
   uses `session.name` and `session.timestamp`; only-fileId-with-timeCreated
   input falls through to `fileId.timeCreated`; rootName beats nothing.
4. `assembleNormalized` — session-zero spreads correctly when present;
   `lapIndex` falls back to position when missing on a lap row.
5. `assembleNormalized` — `deviceInfo` composition: `fileIds` rows tagged
   `_source: "fileId"`; `devices` rows tagged `_source: "deviceInfo"`;
   `software` (when supplied) tagged `_source: "software"`;
   `deviceAuxBattery` rows tagged `_source: "deviceAuxBatteryInfo"` —
   matching today's union of FFP and Garmin behavior.
6. Regression: existing FFP fixture-based assertions (whatever
   `src/parse-ffp.normalize.test.ts` covers today) still hold after rewire.

No new mocks. All tests use plain object literals as `Extracted` bundles.

## Affected artifacts

- **Add** `src/normalize-shape.ts` (or chosen name).
- **Add** `src/normalize-shape.test.ts`.
- **Modify** `src/parse-ffp.ts` — rewire `normalizeFFP` through the seam,
  add `FFP_PASSES` const and `extractFromFfp` local function.
- **Add** `context/adr/0001-vendor-adapter-seam.md`.
- **Modify** `context/adr/README.md` — move ADR-0001 from "Planned" to
  "Index".
- **Untouched:** `src/parse-garmin.ts`, `src/normalize.ts`,
  `src/index.ts`, `src/cli/**`, all CLI tests, README, CHANGELOG (changelog
  entry waits until parent #04 closes and `1.3.0` is tagged).

## Dependencies

- None on other sub-issues. This is the first slice; sub-issue #04b depends
  on this one.
