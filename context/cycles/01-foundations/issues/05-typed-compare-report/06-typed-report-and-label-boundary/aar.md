1. Did it go as planned? Yes -- the typed internal report + label boundary landed with behavior preserved.

2. What changed from the sub-issue plan:
- Kept compute helpers co-located in `src/cli/compare-report.ts` for this slice to maximize locality before #7 carve-up.
- Added an explicit synthetic typed-shape test in addition to boundary and byte-for-byte coverage.

3. Carry-forward -- flags to write in the parent, divergence to note for future siblings, notes for the parent issue's AAR:
- No blocking divergence for #7.
- #7 can relocate `compare-report.ts` into a carved directory if module boundaries become clearer during renderer extraction.
