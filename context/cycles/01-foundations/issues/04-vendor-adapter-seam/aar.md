# AAR — Parent issue #04: Vendor adapter seam

1. **Did it go as planned? Yes** — two clean vertical slices, each leaving the
   package publishable and all tests green. The plan to decompose #04b only after
   #04a landed worked: the Garmin extractor interface was written against a real,
   tested assembler rather than speculated types.

2. **What changed from the parent issue plan:**

   - The `Extracted.software` type was widened from a single object to an array
     (`Record<string, unknown>[] | undefined`) to preserve all Garmin software
     rows. This was an open question flagged by #04a and resolved by #04b with
     Alternative A (see ADR-0001 amendment). The seam shape is otherwise
     unchanged.
   - The Garmin smoke test was not added — no Garmin-decoded `.fit` fixture is
     available. Noted in the #04b AAR carry-forward.

3. **ADRs made during this parent issue:**

   - ADR-0001 — Vendor adapter seam (accepted in #04a, amended in #04b).
     See `context/adr/README.md`.

4. **New considerations or constraints surfaced:**

   - `Extracted.software` as a singleton was FFP-shaped by accident; Garmin's
     multi-row reality required widening. The pattern is: design `Extracted`
     fields as arrays when any vendor surfaces the message family as an array.
   - Helper deduplication (`asObjectArray`, `firstRecord`) was punted at the
     rule-of-two. If a third adapter lands, extract to a shared internal module.

5. **Patterns across sub-issue AARs:**

   - Both slices were straightforward rewires. The key risk in each was
     behavioral fidelity; both resolved it through executable tests rather
     than manual inspection.
   - The `software` type change in #04b is the only case where the intermediate
     shape (`Extracted`) itself changed post-#04a. Future adapters should audit
     their message families against `Extracted` before implementation.

6. **Carry-forward — flags to write in the cycle, notes for the PRD AAR:**

   - Combined LOC: 219 → 110 (−109). Both adapters read `parse → extract →
     assemble`. All parent acceptance criteria satisfied.
   - `1.3.0` tag may be cut. README and CHANGELOG entries to be written at
     tagging time.
   - No flags to write into the cycle — this parent closes cleanly.
