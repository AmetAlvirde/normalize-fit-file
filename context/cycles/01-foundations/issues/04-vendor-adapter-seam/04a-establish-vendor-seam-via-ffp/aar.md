# AAR — Sub-issue #04a: Establish the vendor seam via FFP

> Note (2026-05-07): originally numbered `#05`. Renumbered to `#04a` to keep
> sub-issues clearly nested under parent `#04`; cycle parent numbering resumes
> at `#5` for the next parent issue. Historical references to `#05` and `#06`
> in surrounding documents have been rewritten to `#04a` and `#04b`.

## 1. Did it go as planned?

Yes — all acceptance criteria met as specified. 76 tests pass (including the two
smoke tests against a real `.fit` fixture), `tsc --noEmit` clean,
`src/parse-garmin.ts` untouched, no new names in `src/index.ts`.

## 2. What changed from the sub-issue plan

**Module name:** `src/normalize-shape.ts` chosen from the TBD shortlist
(`shape.ts`, `assemble.ts` also considered). `normalize-shape` was selected
because it matches the module's role (shapes the normalized output) and avoids
collision with `normalize.ts`.

**`software` pass application:** The sub-issue description described the
flow as `parse → extract → applyPasses → assemble` (four steps), but the
implementation is `parse → extract → assemble` (three steps) — passes run
_inside_ `extractFromFfp`, not between extract and assemble. This matches the
parent's encounter statement ("parse → extract → assemble, top-to-bottom"),
matches ADR-0001's rationale (pass ownership lives with the extractor), and is
consistent with Alternative C's rejection. The description was loose; the
interface design was correct.

**`software` pass application detail:** The FFP `software` field is a single
object, not an array. Rather than a dedicated single-row helper, it is handled
by wrapping in a one-element array, running `applyPasses`, and taking `[0]`.
This avoids introducing a `applyPassesToRow` function for a single call site.

## 3. Carry-forward

**Flags to write in the parent:**

- Resolve the three existing parent flags (behavior preservation, smoke test
  boundary, open questions on test placement) — all resolved through
  implementation with no behavioral change. See below.

**Notes for the parent issue's AAR:**

- The `Extracted.software` field is typed as a single object (`Record<string,
  unknown> | undefined`) to match FFP's shape. When the Garmin migration slice
  (#04b) lands, it must decide how to represent Garmin's `softwareMesgs` (an
  array) through this field. Options: (a) keep `software` as a single object
  and take `softwareMesgs[0]`, matching today's Garmin behavior where multiple
  software rows collapse to a single `_source: "software"` entry at `_index: 0`;
  (b) expand `software` to an array — but this would change `assembleNormalized`
  and require an ADR amendment. Sub-issue #04b should confirm which Garmin behavior
  today actually is before deciding.

- Combined LOC check is a parent-level acceptance criterion; #04a alone reduced
  `parse-ffp.ts` from 118 LOC to 60 LOC (net −58). `parse-garmin.ts` unchanged
  at 101 LOC. Final delta counted after #04b lands.
