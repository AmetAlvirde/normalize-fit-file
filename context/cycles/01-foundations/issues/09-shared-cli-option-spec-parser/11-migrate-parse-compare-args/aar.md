1. Did it go as planned? Yes -- `parseCompareArgs` now delegates to the shared option-spec parser and the duplicate parser helpers were removed from `fit-path.ts`.
2. What changed from the sub-issue plan:
   - Added `parseCompareArgsSpec` beside `parseCliArgsSpec` in `src/cli/fit-path.ts`.
   - Rewrote `parseCompareArgs` as a thin wrapper around `parseTokens` and `resolveFormatAndOutput`, preserving label derivation via `labelFromPath`.
   - Deleted the private `parseFormatValue`, `inferFormatFromOutputPath`, `isOutputDirectory`, and `readOptionValue` copies from `fit-path.ts` and removed now-unused `node:fs`, `join`, and `resolve` imports.
   - Left `labelFromPath`, `rawOutputPath`, `CliArgs`, `CompareArgs`, `parseCliArgs`, `parseCliArgsSpec`, `option-spec.ts`, `fit-path.test.ts`, CLI runners, `src/index.ts`, and ADRs unchanged.
3. Carry-forward -- flags to write in the parent, divergence to note for future siblings, notes for the parent issue's AAR:
   - No new flags.
   - The narrow `=value` unknown-option edge noted in the sub-issue remains accepted: compare now reports the full unknown token for rejected forms such as `--sample=3` via `parseTokens`. Existing public regression tests pass unchanged, and this keeps compare free of special-case rejected-flag parsing.
   - The parent LOC criterion is not met as written: `fit-path.ts` plus `option-spec.ts` is 348 lines after #11 versus the parent target of less than 260. The substantive goal, removing duplicated parser logic, is met.
   - Verification: `bun test src/cli/fit-path.test.ts`, `bun test src/cli/option-spec.test.ts`, `bun run typecheck`, `bun test`, and `bun run build` passed.
