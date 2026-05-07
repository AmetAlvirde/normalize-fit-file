# ADR-0001 — Vendor adapter seam

**Status:** Accepted  
**Cycle:** `01-foundations` · Parent issue: `#04 Vendor adapter seam`  
**Committed:** Sub-issue #04a (FFP slice; originally numbered #05)

---

## Context

`normalize-fit-file` ships two vendor adapters — `normalizeFFP` (fit-file-parser)
and `normalizeGarmin` (Garmin SDK). Both built the normalized shape from
raw parser output in a single monolithic function. As the field-rename passes
grew (Pass 1: snake_case → camelCase; Pass 2: Stryd display labels → camelCase),
the two functions diverged in how they applied those passes and composed
`deviceInfo`. Any future adapter would have to duplicate the assembly logic and
risk behavioral drift.

The key tensions:

- **Locality vs. duplication.** Each adapter owns its field-rename logic today;
  extracting a shared assembler requires agreeing on an intermediate shape.
- **Flexibility vs. over-engineering.** A registry or port-and-adapter layer
  would be premature with only two adapters; it adds indirection without a
  second consumer.
- **Behavioral fidelity.** The FFP and Garmin fallback chains differ today
  (FFP uses `root.name` and `fileId.timeCreated`; Garmin uses
  `activity0.name` and `activity0.timestamp`). Unification must preserve
  both without collapsing them.

---

## Decision

Split each vendor adapter into two steps:

1. **Extractor** — vendor-specific function `(raw) => Extracted`. Pulls raw
   row arrays, applies the adapter's `Pass[]` list, and returns the
   vendor-agnostic `Extracted` bundle.
2. **Assembler** — shared `assembleNormalized(extracted: Extracted): NormalizedFitData`.
   Builds the normalized shape from the bundle. No field renaming; no I/O;
   pure function.

**`Pass`** is a structural function type `(rows) => rows` — not a named
interface or port. There is no second `Pass` family that would justify
port-and-adapter machinery (rule of three).

**`Extracted`** carries optional fields (`activities`, `software`,
`deviceAuxBattery`, `rootName`) to cover both adapter source sets without
losing information. The assembler uses each only when present.

**Pass list ownership** lives with the adapter's extractor (`FFP_PASSES` next
to `extractFromFfp`). A shared runner that receives the pass list from outside
was rejected — it separates cause (field shape) from effect (rename), making
the dependency chain harder to follow.

All new types (`Pass`, `Extracted`) remain **internal** — not exported from
`src/index.ts`. They are implementation details of the seam, not public API.

---

## Consequences

- `src/parse-ffp.ts` reads top-to-bottom as `parse → extract → assemble`.
- `src/parse-garmin.ts` reads the same way after sub-issue #04b.
- Combined LOC of the two adapter files decreases versus the pre-#04 baseline.
- Any future adapter (e.g. a third FIT parser) routes through `assembleNormalized`
  and supplies its own `Pass[]`. No registry change needed until a third adapter
  arrives.
- The `Extracted` intermediate shape becomes a seam that the test suite can
  drive directly (plain object literals, no parser instantiation).

---

## Alternatives considered

### Alternative B — Adapter object with `extract` method and registry

Each adapter exports an object `{ extract, passes }`. A registry selects the
adapter at runtime. Rejected: adds an object wrapper and a registration step
with no second caller requiring dynamic selection today. Recoverable if a third
adapter lands.

### Alternative C — Pass list lives outside the adapter, applied by a runner

A shared runner receives `passes` externally and applies them between extract
and assemble. Rejected: contradicts the resolved constraint that pass list
ownership is per-adapter. Moves the rename logic away from the code that knows
which field shape to expect, weakening locality.

---

## Amendment — sub-issue #04b (Migrate Garmin through the seam; originally numbered #06)

**`Extracted.software` widened to `Record<string, unknown>[] | undefined`.**

The original type (`Record<string, unknown> | undefined`, singular) was shaped
after FFP, which exposes `software` as a single object at the root of its
parsed output. Garmin's SDK surfaces `softwareMesgs` as an array. Keeping the
singular form would require the Garmin extractor to silently drop all but the
first software row.

**Decision:** widen to an array. `assembleNormalized` now iterates `software`
and emits one `_source: "software"` row per element, each with `_index: i`.
The assembler's `software == null` guard still short-circuits cleanly when the
field is absent.

**FFP impact (one line):** the FFP extractor previously wrapped the single
raw object in `[obj]` and then indexed `[0]` back out. It now drops the `[0]`
and yields the single-element array directly. End-to-end FFP behavior is
unchanged (still one `_source: "software"` row at `_index: 0`).

**Alternatives considered and rejected:**

- *Take `softwareMesgs[0]`* — keeps the singular type but silently drops
  rows when Garmin emits more than one software entry. Rejected: behavior
  preservation is load-bearing.
- *Add a parallel `softwareRows` field* — two fields for one concern, with
  no caller distinguishing them. Rejected: adds Extracted surface area and a
  branch in the assembler for no payoff.

The seam shape is otherwise unchanged. `Pass`, `Extracted`, and
`assembleNormalized` remain internal and non-exported.
