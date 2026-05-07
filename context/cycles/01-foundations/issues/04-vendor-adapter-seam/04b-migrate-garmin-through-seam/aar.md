# AAR — Sub-issue #04b: Migrate Garmin through the seam

> Note (2026-05-07): originally numbered `#06`. Renumbered to `#04b` to keep
> sub-issues nested under parent `#04`; cycle parent numbering resumes at
> `#5` for the next parent issue.

1. **Did it go as planned? Yes** — all acceptance criteria met in a single
   implementation pass. The rewire was mechanical once the software-widening
   design was confirmed.

2. **What changed from the sub-issue plan:**

   - The characterization test was written so that every test except one
     (`null lapIndex falls back to positional index`) passed on the
     pre-rewire code. That one test was intentionally red before the rewire
     and green after — serving as a minimal tracer bullet. The sub-issue
     described this as TDD-style: write the target behavior, then ship it.

   - **`timestamp` fallback flag** — Resolved: non-issue. The assembler adds
     `?? file0?.timeCreated` to the chain that today's Garmin code omits.
     No observable divergence: the characterization test fixture always sets
     `session0.timestamp`; in real Garmin files `activity0?.timestamp` is
     essentially always set. The extra fallback is unreachable in practice.
     No AAR flag needed.

   - **`lapIndex` non-numeric divergence flag** — Resolved: behavioral change
     accepted. Current code `{ lapIndex: i, ...objectToHybrid(lap) }` lets a
     null `lapIndex` spread-clobber the positional index. The assembler
     uses `typeof lap.lapIndex === "number" ? lap.lapIndex : i`, producing
     positional fallback for null. Garmin SDK never emits null `lapIndex`,
     so this is theoretical. The assembler's rule (numeric or position) is
     simpler and correct. Verified by the characterization test.

   - **Helper sharing flag** — Resolved: leave duplicated. `asObjectArray`
     (two lines) is identical in `parse-ffp.ts` and `parse-garmin.ts`.
     `firstRecord` lives in `parse-garmin.ts` only. Extracting to a shared
     internal module adds a cross-file dependency with no leverage at this
     scope. If a third adapter lands, the rule of three applies and extraction
     becomes worth doing.

   - `parse-ffp.ts` went from 60 LOC (after #04a) to 61 LOC (one line
     changed to drop `[0]`, but the surrounding context gained a newline in
     the array return). Still 57 LOC below the pre-#04 baseline of 118.

3. **Carry-forward:**

   - **Parent AAR:** Parent issue #04 is now fully closed. All acceptance
     criteria are checked. Combined LOC: 219 → 110 (−109). Both adapters
     read `parse → extract → assemble`. `1.3.0` tag may be cut.
   - No open flags for future siblings. No ADR changes beyond the in-place
     amendment already written.
   - The optional Garmin smoke test (`src/parse-garmin.smoke.test.ts`) was
     not added — no Garmin-decoded `.fit` fixture is on hand. If one becomes
     available, mirror the FFP smoke test pattern with
     `FIT_SMOKE_FIXTURE_GARMIN`.
