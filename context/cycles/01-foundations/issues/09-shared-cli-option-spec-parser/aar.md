# AAR -- Parent issue #09: Shared CLI option-spec parser

1. **Did it go as planned? Yes** -- both parse-* and compare CLI argument paths now use one shared option-spec parser while preserving tested CLI behavior.

2. **What changed from the parent issue plan:**

- The shared parser landed as `src/cli/option-spec.ts` with declarative `ParseSpec` data, `parseTokens`, `resolveFormatAndOutput`, and shared format parsing.
- `parseCliArgs` and `parseCompareArgs` remain the stable internal CLI surfaces, but both are now thin wrappers around specs plus small command-specific post-parse logic.
- Specs were co-located in `fit-path.ts` rather than moved beside individual runners because `parseCliArgs` is shared by both parse runners and the two specs read cleanly together.
- No ADR was written. The option-spec shape is internal, the alternatives remain recoverable, and the rationale is captured in the sub-issue documents and AARs.
- The raw LOC acceptance criterion was not met as written: `fit-path.ts` plus `option-spec.ts` is 348 lines after closure, not less than the original 260-line `fit-path.ts`. The more important structural criterion was met: option-token parsing, `=` value parsing, format/output conflict logic, directory-vs-file output detection, and default-path resolution now live in one place.

3. **ADRs made during this parent issue:**

- None.

4. **New considerations or constraints surfaced:**

- Behavior preservation remained the controlling constraint; unchanged `fit-path.test.ts` and CLI tests were the regression guard.
- The shared parser reports the full token for unknown options with `=value` syntax. For compare, this is a narrow user-visible wording difference for rejected flags such as `--sample=3`, accepted because it avoids reintroducing compare-specific rejected-flag parsing and existing public regression tests pass unchanged.
- Internal CLI parsing is now a reusable seam, but it is still intentionally not exported from `src/index.ts`.

5. **Patterns across sub-issue AARs:**

- #10 established behavior with seam tests for the parser primitives, then migrated the more complex parse-* wrapper.
- #11 reused the established seam without growing `option-spec.ts`'s public API and relied on unchanged `fit-path.test.ts` for compare behavior preservation.
- Both slices favored stable CLI wrappers over moving consumer imports.

6. **Carry-forward -- flags to write in the cycle, notes for the PRD AAR:**

- Parent #9 closes with no new cycle flags.
- `1.5.0` may be tagged after this slice lands.
- Verification at parent closure: `bun run typecheck`, `bun test`, and `bun run build` passed.
