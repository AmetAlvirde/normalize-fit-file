1. Did it go as planned? Yes -- `parseCliArgs` now delegates token parsing and output resolution to the shared option-spec module while preserving existing behavior.
2. What changed from the sub-issue plan:
   - Added `src/cli/option-spec.ts` with option-spec types, `parseTokens`, `resolveFormatAndOutput`, and the shared format-value parser used by the parse-* spec.
   - Added `src/cli/option-spec.test.ts` covering boolean flags, required-value syntax, missing values, unknown options, positional bounds, conflict detection, directory output resolution, and string/function default basenames.
   - Rewrote `parseCliArgs` as a spec-backed wrapper and left `parseCompareArgs`, `rawOutputPath`, `fit-path.test.ts`, CLI runners, `src/index.ts`, ADRs, README, and changelog unchanged.
   - Kept the current compare-only helper copies in `fit-path.ts`; #11 is still the planned slice that migrates compare and collapses those duplicates.
3. Carry-forward -- flags to write in the parent, divergence to note for future siblings, notes for the parent issue's AAR:
   - No new flags.
   - #11 should consume the `defaultBasename` string/function hook and remove the remaining compare-side inline parser/helper logic from `fit-path.ts`.
   - Verification: `bun test src/cli/option-spec.test.ts`, `bun test src/cli/fit-path.test.ts`, `bun run typecheck`, and `bun test` passed. A direct shell `tsc --noEmit` invocation was intercepted by the local tool-version manager before TypeScript ran; the project script executed the same no-emit check successfully.
