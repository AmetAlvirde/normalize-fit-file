# Sub-issue #04b — Migrate Garmin through the seam

> Note (2026-05-07): originally numbered `#06`. Renumbered to `#04b`; cycle
> parent numbering resumes at `#5` for the next parent issue.

Parent: [#04 Vendor adapter seam](../issue.md) · Cycle: `01-foundations` ·
Closes parent and unlocks tag `1.3.0`.

## Description

Route `normalizeGarmin` through the same `parse → extract → assemble`
seam that `normalizeFFP` adopted in sub-issue #04a. After this slice,
`src/parse-garmin.ts` reads top-to-bottom in the same shape as
`src/parse-ffp.ts`, with `GARMIN_PASSES: readonly Pass[] = []` declared
next to `extractFromGarmin`.

The slice resolves the open flag carried from #04a: `Extracted.software`
must accept Garmin's multi-row reality without losing FFP's single-row
shape, and without breaking either adapter's observable output.

This slice also closes a pre-existing test gap: there is no unit test for
`normalizeGarmin` today (only the FFP path has fixture tests). Before
rewiring, this slice adds a characterization test that captures today's
observable behavior on a synthetic raw Garmin payload, then preserves
that test unchanged across the rewire. This makes "behavior preserved"
an executable claim, not a manual one.

## Dependency classification

| Dependency | Category | Testing strategy |
| --- | --- | --- |
| `src/normalize-shape.ts` (`Extracted`, `assembleNormalized`, `applyPasses`, `Pass`) | In-process | Drive directly through `normalizeGarmin`'s rewire and through `normalize-shape.test.ts` for the new multi-software path. |
| `@garmin/fitsdk` | Collaborator-owned, in-process JS | `normalizeGarmin` accepts already-decoded raw payloads; the SDK is invoked only by the CLI. No new mocking. The new characterization test feeds a hand-built payload that mirrors decoder output. |
| `src/normalize.ts` (`objectToHybrid`, `NormalizedFitData`) | In-process | Already exercised; no change. |
| `js-yaml`, `node:fs/promises`, `node:path` | Not in scope | Untouched. |

No new ports introduced. `Pass` remains a structural function type.
`GARMIN_PASSES` is the empty array — the seam exists to *allow* per-vendor
passes, not to require them.

## Interface design

All new types remain **internal** (not exported from `src/index.ts`).
This slice modifies the existing `Extracted` shape and `assembleNormalized`
behavior in one narrow spot; everything else stays as #04a left it.

### Chosen design — Alternative A: widen `software` to an array

**Module change** — `src/normalize-shape.ts`:

```ts
export type Extracted = {
  // ...unchanged fields...
  // Was: software?: Record<string, unknown> | undefined
  software?: Record<string, unknown>[];
  // ...unchanged fields...
};
```

`assembleNormalized` iterates `software` with `_source: "software"` and
`_index: i`, matching today's Garmin emission for multiple software rows
and FFP's single-row case (now wrapped as `[obj]` by the FFP extractor).

**FFP extractor** — `src/parse-ffp.ts` (one-line change):

The current FFP extractor wraps the single `software` object, runs
`applyPasses`, and indexes `[0]`. After this slice it omits the `[0]`
and yields the array directly:

```ts
const software =
  rawSoftware != null &&
  typeof rawSoftware === "object" &&
  !Array.isArray(rawSoftware)
    ? applyPasses([rawSoftware as Record<string, unknown>], FFP_PASSES)
    : undefined;
```

**Garmin extractor** — new `extractFromGarmin(raw): Extracted` local to
`src/parse-garmin.ts`, declared next to `const GARMIN_PASSES: readonly Pass[] = []`:

```ts
function extractFromGarmin(rawData: unknown): Extracted {
  const root = firstRecord(rawData);
  const messages = root?.messages;
  const msg = (messages && typeof messages === "object")
    ? (messages as Record<string, unknown[]>)
    : ({} as Record<string, unknown[]>);

  return {
    sessions:    applyPasses(asObjectArray(msg.sessionMesgs),    GARMIN_PASSES),
    laps:        applyPasses(asObjectArray(msg.lapMesgs),        GARMIN_PASSES),
    records:     applyPasses(asObjectArray(msg.recordMesgs),     GARMIN_PASSES),
    fileIds:     applyPasses(asObjectArray(msg.fileIdMesgs),     GARMIN_PASSES),
    devices:     applyPasses(asObjectArray(msg.deviceInfoMesgs), GARMIN_PASSES),
    sports:      applyPasses(asObjectArray(msg.sportMesgs),      GARMIN_PASSES),
    activities:  applyPasses(asObjectArray(msg.activityMesgs),   GARMIN_PASSES),
    software:    applyPasses(asObjectArray(msg.softwareMesgs),   GARMIN_PASSES),
    deviceAuxBattery: applyPasses(
      asObjectArray(msg.deviceAuxBatteryInfoMesgs),
      GARMIN_PASSES
    ),
    // rootName intentionally omitted — Garmin has no root-level name fallback
  };
}

export function normalizeGarmin(rawData: unknown): NormalizedFitData {
  return assembleNormalized(extractFromGarmin(rawData));
}
```

The empty-`messages` short-circuit in today's `normalizeGarmin` (returning
the canonical empty `NormalizedFitData`) is replaced by feeding the
assembler an `Extracted` whose row arrays are all empty. The assembler
already guarantees that this produces the canonical empty shape — the
behavior is preserved, and the special case is no longer special.

### Invariants

- `assembleNormalized` remains pure; no I/O; no input mutation.
- `applyPasses(rows, [])` returns a new array — `GARMIN_PASSES = []`
  exercises this path on every call.
- For both adapters: `software === undefined` ⇒ no `_source: "software"`
  rows in `deviceInfo`. `software === []` ⇒ also no rows (empty iteration).
  `software` of length N ⇒ N rows, indexed 0..N-1. This is observable
  parity with today's Garmin behavior and a strict superset of #04a's
  single-row FFP behavior.

### Error modes

- `rawData` not an object, or `messages` missing/not-an-object:
  `extractFromGarmin` returns an `Extracted` with all empty arrays and
  no `software` key set. `assembleNormalized` produces the canonical
  empty `NormalizedFitData`, matching today.

### Alternatives considered

- **Alternative B — Keep `software` as single object; Garmin extractor
  takes `softwareMesgs[0]`.** Rejected: drops rows when a Garmin file
  emits more than one software entry. Behavior preservation is the
  parent's load-bearing constraint (per parent flag and #04a AAR).

- **Alternative C — Add a parallel `softwareRows` field, keep `software`
  as single object.** Rejected: two fields for one concern, with no
  caller distinguishing them. Adds Extracted surface area and a branch
  inside the assembler for no payoff.

### Design-it-twice rationale

A widens one field by one type constructor (`T | undefined` → `T[] |
undefined`) and pushes one line of glue into the FFP extractor (drop
the trailing `[0]`). B preserves the type but silently drops Garmin
data. A wins on behavior fidelity at no real complexity cost. The
ADR amendment is small and the assembler change is localized to one
`if (software != null)` block.

### Open questions resolved through implementation

- **Does the Garmin metadata `timestamp` fallback gain a `file0.timeCreated`
  step?** Today's Garmin: `session0?.timestamp ?? activity0?.timestamp`.
  Assembler: `... ?? file0?.timeCreated`. In real Garmin payloads
  `activity0?.timestamp` is essentially always set, so the fallback is
  unreachable. Implementation must verify on the existing characterization
  fixture and on the Garmin smoke fixture (if available) that no observable
  output changes. If a divergence is found, this becomes a flag carried into
  the parent AAR. **Resolve through implementation.**

- **`lapIndex` resolution for non-numeric values.** Today's Garmin spread
  pattern (`{ lapIndex: i, ...objectToHybrid(lap) }`) keeps any
  truthy `lap.lapIndex` value, including non-numbers. The assembler keeps
  `lap.lapIndex` only if it is a `number`. Garmin SDK lap rows have
  numeric `lapIndex`, so the divergence is theoretical. The
  characterization test exercises both code paths on synthetic data to
  confirm. **Resolve through implementation.**

## Acceptance criteria

- [ ] `Extracted.software` widened to `Record<string, unknown>[] | undefined`.
- [ ] `assembleNormalized` updated to iterate `software` and emit one
  `deviceInfo` entry per row, with `_source: "software"` and `_index: i`.
- [ ] `src/parse-ffp.ts` adjusted: FFP extractor produces `software` as
  the array form (drop the trailing `[0]`). FFP behavior unchanged
  end-to-end (single object in raw still produces a single
  `_source: "software"` row at `_index: 0`).
- [ ] `src/parse-garmin.ts` rewired:
  - `const GARMIN_PASSES: readonly Pass[] = []` declared at top.
  - `extractFromGarmin(raw): Extracted` local function.
  - `normalizeGarmin(raw)` becomes
    `assembleNormalized(extractFromGarmin(raw))` with no logic between.
- [ ] `firstRecord` and `asObjectArray` helpers in `parse-garmin.ts`
  remain (or move to a shared utility — implementer's choice; the
  helpers are also used in `parse-ffp.ts`). If shared, place in a new
  internal helper module, **not** exported from `src/index.ts`.
- [ ] New `src/parse-garmin.normalize.test.ts` written **before** the
  rewire (characterization), capturing today's observable Garmin
  behavior on a synthetic raw payload. The same test file passes
  unchanged after the rewire.
- [ ] Existing `src/normalize-shape.test.ts` updated:
  - The single-`software`-row path becomes a single-element-array case.
  - A new test covers two-software-row input → two `deviceInfo` rows
    with `_index: 0` and `_index: 1`.
- [ ] `src/parse-ffp.normalize.test.ts` and `src/parse-ffp.smoke.test.ts`
  pass **unchanged**.
- [ ] `tsc --noEmit` passes.
- [ ] `bun test` passes locally.
- [ ] Combined LOC of `src/parse-ffp.ts` + `src/parse-garmin.ts`
  decreases versus the pre-parent baseline (`#04` start). #04a already
  cut `parse-ffp.ts` by 58 LOC; this slice must not erase that gain on
  net across the two files.
- [ ] **Documentation**: `context/adr/0001-vendor-adapter-seam.md`
  amended in-place to reflect the `software` widening (a short
  "Amendment — sub-issue #04b" section). The decision itself does not
  reverse — the seam shape is unchanged; only one field's type is broadened.
- [ ] Parent issue #04's acceptance criteria fully satisfied; combined
  LOC criterion checked and recorded in the parent AAR.

## Proposed tests

### New: `src/parse-garmin.normalize.test.ts` (characterization)

Written and committed **before** the rewire. Same file passes after.
Covers the observable surface of `normalizeGarmin`:

1. Empty input — `normalizeGarmin(undefined)` and `normalizeGarmin({})`
   both return the canonical empty `NormalizedFitData`.
2. `messages` missing or non-object → canonical empty.
3. Full happy path on a synthetic raw payload that mirrors a Garmin
   decoder result (sessionMesgs, lapMesgs, recordMesgs, fileIdMesgs,
   deviceInfoMesgs, activityMesgs, sportMesgs, softwareMesgs with
   **two** entries, deviceAuxBatteryInfoMesgs):
   - `metadata` — sport / subSport precedence (session > sport row),
     name / timestamp precedence (session > activity), totalTimerTime
     and startTime from session, fileId / activity / sport row spreads.
   - `deviceInfo` order: `fileId` rows, then `deviceInfo` rows, then
     **all** `software` rows (each indexed), then `deviceAuxBatteryInfo`
     rows.
   - `laps[i].lapIndex`: number when present on the row; falls back to
     position when missing.
   - `records` length matches `recordMesgs` length; key shape unchanged
     (no FFP-style rename — Garmin SDK is already camelCase).
4. Single-row `softwareMesgs` → exactly one `_source: "software"` row at
   `_index: 0`.
5. Zero-row `softwareMesgs` (empty array) → no `_source: "software"`
   rows in `deviceInfo`.

### Updated: `src/normalize-shape.test.ts`

- Update the existing single-`software` assertion to use the array
  shape (one element).
- Add: two-element `software` array → two `deviceInfo` rows with
  `_source: "software"` and `_index` 0 and 1.
- Add: empty-array `software` (`software: []`) → no `_source: "software"`
  rows.

### Optional: `src/parse-garmin.smoke.test.ts`

If the maintainer has a Garmin-decoded `.fit` fixture available, add a
smoke test gated on `FIT_SMOKE_FIXTURE_GARMIN` (mirroring the FFP smoke
test pattern). **Not** an acceptance criterion — parent #04 only requires
the FFP smoke test. Listed here so the implementer remembers to consider
it; skip if no fixture is on hand.

No new mocks. All non-smoke tests use plain object literals.

## Affected artifacts

- **Modify** `src/normalize-shape.ts` — widen `Extracted.software` to
  `Record<string, unknown>[] | undefined`; update `assembleNormalized`
  to iterate.
- **Modify** `src/parse-ffp.ts` — drop trailing `[0]` on the FFP
  extractor's `software` line.
- **Modify** `src/parse-garmin.ts` — full rewire to the seam.
  Add `GARMIN_PASSES`, `extractFromGarmin`. The empty-messages
  short-circuit is removed; canonical-empty behavior comes from the
  assembler on empty `Extracted` rows.
- **Add** `src/parse-garmin.normalize.test.ts` (characterization).
- **Modify** `src/normalize-shape.test.ts` — update the single-software
  test to array form; add multi-row and empty-array cases.
- **Modify** `context/adr/0001-vendor-adapter-seam.md` — append
  "Amendment — sub-issue #04b" recording the `software` widening, with
  the rationale (Garmin parity without losing FFP fidelity).
- **Untouched:**
  - `src/index.ts` — public exports unchanged. No new names exposed.
  - `src/normalize.ts` — unchanged.
  - `src/cli/parse-garmin.ts` — calls `normalizeGarmin(rawPayload)` with
    the same signature; no change.
  - `src/ffp-garmin-field-names.ts`, `src/ffp-stryd-second-pass.ts` —
    unchanged. They are FFP-only passes; Garmin's pass list is empty.
  - README, CHANGELOG — entries written when parent #04 closes and
    `1.3.0` is tagged.

## Dependencies

- **Upstream:** sub-issue #04a (the seam itself). Done.
- **Downstream:** none. This slice closes parent #04. Cycle release
  `1.3.0` is tagged after this slice lands and the parent AAR is written.

## Flags

- [ ] **Behavior preservation across the metadata `timestamp` fallback.**
  Today's Garmin omits `file0?.timeCreated` from the chain; the assembler
  includes it. Resolve through implementation by checking both the
  characterization fixture and (if available) a real Garmin-decoded
  `.fit`. If divergence is observable, escalate to the parent AAR.
- [ ] **`lapIndex` non-number divergence.** Theoretical; resolve via the
  characterization test by including a synthetic lap with a non-numeric
  `lapIndex` (e.g. `null`) and asserting the assembler's behavior
  (positional fallback) is the one this slice ships, then checking that
  Garmin SDK output never produces such a value.
- [ ] **Helper sharing decision.** `firstRecord` and `asObjectArray`
  exist in both parse files. Implementer decides during the slice whether
  to extract them to a shared internal module or leave duplicated. Either
  is acceptable; record the decision in the AAR.
