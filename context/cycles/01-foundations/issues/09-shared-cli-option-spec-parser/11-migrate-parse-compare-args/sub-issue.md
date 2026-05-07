# Sub-issue #11 — Migrate `parseCompareArgs`; collapse `fit-path.ts`

Parent: [#9 Shared CLI option-spec parser](../issue.md) · Cycle:
`01-foundations`. Closes parent #9 and unlocks tag `1.5.0`.

## Description

Express compare's option spec against the API established in #10
(`option-spec.ts`'s `ParseSpec` + `parseTokens` +
`resolveFormatAndOutput`), migrate `parseCompareArgs` to delegate to
those primitives, and delete the duplicate helpers still living in
`fit-path.ts`. After this slice, both parsers go through the shared
module; nothing in `fit-path.ts` re-implements option-token parsing,
format-value parsing, dir-vs-file detection, or default-path
resolution.

The spec API as it stands today (chosen and shipped in #10) cleanly
expresses compare's case:

- 2 positionals (`min: 2, max: 2`) — supported via
  `Positionals.{min,max}`.
- `-f`/`--format` and `-o`/`--output` — same shape as in
  `parseCliArgsSpec`.
- No `-r`/`-s` — simply omitted from the flag list. `parseTokens`'s
  unknown-option path produces `Unknown option: <token>`, which is
  what `fit-path.test.ts` already asserts for `-r`, `--raw`, `-s`,
  `--sample`, and `--verbose` against compare.
- Default basename `"comparison-report"` (string) — supported via
  `OutputResolution.defaultBasename` accepting a literal string.
- Label derivation from positional basenames stays as a small
  post-parse step in `parseCompareArgs` (it is compare-specific
  domain logic, not option-parsing).

No revision to `option-spec.ts`'s public API is required. (See "Open
questions" for the one minor behavior-divergence note that would only
matter if the user wants byte-identical error messages on a
specific edge case the existing test suite does not cover.)

After this slice, `fit-path.ts` should contain only:

- `CliArgs`, `CompareArgs` types,
- `labelFromPath` (compare-only domain helper),
- `rawOutputPath` (parse-* output helper),
- `parseCliArgsSpec`, `parseCompareArgsSpec` constants,
- `parseCliArgs`, `parseCompareArgs` thin wrappers.

The duplicated private helpers (`parseFormatValue`,
`inferFormatFromOutputPath`, `isOutputDirectory`, `readOptionValue`)
are deleted; the live versions are the ones in `option-spec.ts`.

## Dependency classification

| Dependency | Category | Testing strategy |
| --- | --- | --- |
| `src/cli/option-spec.ts` (`parseTokens`, `resolveFormatAndOutput`, `parseFormatValue`, type exports) | In-process | Already covered by `option-spec.test.ts`. The compare migration exercises the same primitives; behavior preservation is the regression contract observed via `fit-path.test.ts`. |
| `node:path` (`basename`, `join`, `resolve`) | In-process | Pure. Existing tests cover resolved absolute paths via `process.cwd()`. Unchanged. |
| `node:fs` (`existsSync`, `statSync`) | Irreplaceable | Already encapsulated inside `option-spec.ts`'s `isOutputDirectory`. Existing dir-vs-file test in `fit-path.test.ts` (`mkdirSync` / `rmSync`) remains the regression guard. |
| `src/cli/compare.ts` (caller of `parseCompareArgs`) | In-process | Untouched — keeps importing `parseCompareArgs` and `CompareArgs` by the same names. |
| `src/cli/parse-ffp.ts`, `src/cli/parse-garmin.ts` | In-process | Untouched. |

No new ports introduced. No new mocks.

## Interface design

All changes are **internal**. The exported surface of `fit-path.ts`
to the rest of `src/cli/` is unchanged: `CliArgs`, `CompareArgs`,
`parseCliArgs`, `parseCompareArgs`, `rawOutputPath` keep their
names, signatures, and return shapes. `option-spec.ts`'s public
surface does not grow in this slice.

### Compare's option spec

```ts
const parseCompareArgsSpec: ParseSpec = {
  positionals: {
    min: 2,
    max: 2,
    missingMessage: "Missing normalized file paths (need two positional arguments)",
  },
  flags: [
    {
      long: "--format",
      short: "-f",
      value: "required",
      key: "format",
      parse: parseOptionFormatValue,
      onValue: (state, parsed) => {
        state.format = parsed;
      },
    },
    {
      long: "--output",
      short: "-o",
      value: "required",
      key: "output",
      parse: raw => raw,
      onValue: (state, parsed) => {
        state.output = parsed;
      },
    },
  ],
};
```

`parseOptionFormatValue` is the existing
`parseFormatValue` re-export from `option-spec.ts` (already
imported in `fit-path.ts` after #10 under that local alias).

### `parseCompareArgs` after migration

```ts
export function parseCompareArgs(argv: string[]): CompareArgs {
  const parsed = parseTokens(argv, parseCompareArgsSpec);
  const fileA = parsed.positionals[0]!;
  const fileB = parsed.positionals[1]!;
  const { format, output } = resolveFormatAndOutput({
    defaultBasename: "comparison-report",
    formatExplicit: parsed.state.format as "json" | "yaml" | undefined,
    outputOpt: parsed.state.output as string | undefined,
  });

  return {
    fileA,
    fileB,
    labelA: labelFromPath(fileA),
    labelB: labelFromPath(fileB),
    format,
    output,
  };
}
```

### Helpers to delete from `fit-path.ts`

After the migration:

- `parseFormatValue` (the file-private copy) — delete; the
  `parseOptionFormatValue` import from `option-spec.ts` covers
  both specs.
- `inferFormatFromOutputPath` — delete; lives in `option-spec.ts`.
- `isOutputDirectory` — delete; lives in `option-spec.ts`.
- `readOptionValue` — delete; lives in `option-spec.ts` as a
  private function used by `parseTokens`.

`node:fs` imports (`existsSync`, `statSync`) become unused after
those deletions and should also be removed from `fit-path.ts`.
`node:path`'s `join` is also no longer needed by `fit-path.ts`
(it was only used in the inline default-path branch);
`basename` and `resolve` may or may not still be needed
depending on whether `labelFromPath` keeps its `basename` call —
it does, so `basename` stays.

### Invariants

- **Behavior preservation, observed via `fit-path.test.ts`.** The
  existing test file passes unchanged. Specifically:
  - "fewer than two positionals throws" — `parseTokens`'s
    `min: 2` enforcement throws the spec's `missingMessage`.
  - "more than two positionals throws" — `parseTokens`'s
    `max: 2` enforcement throws `Unexpected extra arguments: …`
    using the over-max positionals.
  - "--raw, --sample, unknown flags throw" — every rejected
    token is naturally an unknown option to compare's spec, so
    `parseTokens` throws `Unknown option: <token>`. The
    existing test regexes (`/Unknown option: --raw/`,
    `/Unknown option: -r/`, `/Unknown option: --sample/`,
    `/Unknown option: -s/`, `/Unknown option/`) all still match.
  - "invalid --format throws" — `parseOptionFormatValue` throws
    `Invalid --format value: <v> (expected json or yaml)`,
    matching today's wording.
  - "explicit --format conflicts with -o extension" —
    `resolveFormatAndOutput` throws the conflict error with the
    same wording (already shipped in #10).
  - "default output uses comparison-report.<format>" — covered
    by the `defaultBasename: "comparison-report"` path in
    `resolveFormatAndOutput`.
  - All other cases (basic positional/label/format/output
    parsing) reduce to the spec.
- **No new error wording.** Every error string thrown by
  `parseCompareArgs` after migration is one of the strings
  already thrown by `option-spec.ts` (matched today by
  `fit-path.test.ts`'s regex assertions).
- **`labelFromPath` stays where it is.** It is compare's only
  domain-specific post-parse step and does not belong in
  `option-spec.ts`.

### Error modes

- `parseCompareArgs` does not introduce new error paths. Every
  throw originates in `parseTokens` or `resolveFormatAndOutput`.

### Alternatives considered

- **Move `parseCompareArgsSpec` next to `compare.ts` (the
  runner).** Considered for symmetry with the spec-as-data
  philosophy. Rejected because `parseCliArgsSpec` lives in
  `fit-path.ts` (per #10's outcome), and asymmetric placement
  would obscure the "fit-path.ts is the CLI option home" pattern
  that #10 established. If a future cycle thins `fit-path.ts`
  further, the specs can move with it.

- **Inline-define `parseCompareArgsSpec` inside
  `parseCompareArgs`'s function body.** Rejected because the
  spec is a top-level constant in `parseCliArgs`'s case (per
  #10) and visible as a value when reading the file; matching
  that pattern keeps both parsers symmetric.

### Design-it-twice rationale

The spec API itself was already design-it-twice'd in #10
(declarative object vs. small builder vs. tagged union). #11 is
applying that established design to a second caller. The only
real choice is spec placement (above), which is a locality
question, not a design question.

### Open questions resolved through implementation

- **Behavior divergence on `=`-syntax for unknown flags.**
  Today's `parseCompareArgs` has explicit pre-strip handlers for
  `-s`, `--sample`, `-s=…`, `--sample=…`: all four throw
  `Unknown option: -s` (or `--sample`) without the `=value`
  suffix. After migration, the four-token forms fall through to
  `parseTokens`'s unknown-option path, which throws
  `Unknown option: <full-token>` — i.e., `Unknown option: --sample=3`
  rather than `Unknown option: --sample`. The existing test
  suite does **not** cover the `=`-syntax case for these
  rejected flags (only the separated form `--sample 3`), so the
  test suite passes unchanged. The wording change is a
  user-visible diff in this narrow edge case. **Resolve through
  implementation:** if the implementer judges the divergence
  acceptable (it's a clearer error — the user sees the full
  token they typed), keep it. If not, the fix is small (strip
  the `=value` from the token before formatting the error in
  `option-spec.ts`'s unknown-option path). Flag to the user
  before merging if the choice is to keep the divergence; the
  cycle PRD's success metric "0 changed CLI flag names" arguably
  doesn't extend to error-message wording for tokens that don't
  exist on either side, but the user owns that call.

- **ADR for the option-spec design pattern?** #10 chose to
  defer the ADR (per the parent issue's flag list). With #11,
  the design is applied twice and the pattern is now the
  canonical CLI parsing approach for the package. The bar for
  ADR-0003 is the same as for any ADR: hard to reverse,
  surprising without context, real trade-off. The option-spec
  shape is internal and the alternatives are recoverable from
  here, so an ADR may not be required. **Resolve through
  implementation:** decide while migrating. If the design
  feels self-explanatory after both migrations, skip the ADR;
  if a future maintainer would benefit from the
  declarative-vs-builder rationale, write ADR-0003 with the
  reasoning already drafted in #10's `sub-issue.md`.

- **Parent issue's LOC acceptance criterion.** The parent's
  criterion "combined LOC of `fit-path.ts` plus the new parser
  module is smaller than today's `fit-path.ts` (260 LOC)" is
  not meetable as written: `option-spec.ts` alone is ~170 LOC
  after #10, and `fit-path.ts` after #11 will be ~120–150 LOC,
  for a combined ~290–320 LOC. The meaningful goal —
  zero duplication between the two parser code paths — *is*
  meetable and is the substantive criterion. **Resolve through
  implementation:** flag this to the user when closing #11.
  Either soften the parent acceptance criterion to "no
  duplicated logic across the two parsers" or accept that the
  raw-LOC criterion will be marked
  `not met as written; substantively met` in the AAR.

## Acceptance criteria

- [ ] `parseCompareArgsSpec` exists in `fit-path.ts` (or in a
  sibling spec module if the implementer prefers; default:
  `fit-path.ts` to match #10's pattern). Spec entries cover the
  two positionals, `-f`/`--format`, `-o`/`--output`, and nothing
  else.
- [ ] `parseCompareArgs` is rewritten to:
  - Call `parseTokens(argv, parseCompareArgsSpec)`.
  - Read `fileA`, `fileB` from `parsed.positionals`.
  - Call `resolveFormatAndOutput` with
    `defaultBasename: "comparison-report"`,
    `formatExplicit: parsed.state.format`,
    `outputOpt: parsed.state.output`.
  - Return a `CompareArgs` literal — same shape as today,
    `labelA` / `labelB` derived via the existing `labelFromPath`.
  - Contain **no** inline option-token loop, no inline
    format-value parser, no inline `=`-syntax handler, no inline
    directory-vs-file detection, no inline default-path
    resolution. All of that is delegated to `option-spec.ts`.
- [ ] The following are **deleted** from `fit-path.ts`:
  - private `parseFormatValue` function,
  - private `inferFormatFromOutputPath` function,
  - private `isOutputDirectory` function,
  - private `readOptionValue` function,
  - the `node:fs` import (`existsSync`, `statSync`) if it
    becomes unused,
  - the `node:path` `join` import if it becomes unused.
- [ ] `labelFromPath` and `rawOutputPath` are unchanged.
- [ ] `CliArgs` and `CompareArgs` types are unchanged.
- [ ] `parseCliArgs` and `parseCliArgsSpec` are unchanged
  (no edits required).
- [ ] None of the new names appear in `src/index.ts`. (No new
  names are introduced anyway; only an internal spec constant.)
- [ ] **Behavior preservation.** `src/cli/fit-path.test.ts`
  passes **unchanged**. No assertion is weakened, no fixture is
  altered, no error-message regex is loosened. Every existing
  `toThrow(/.../)` regex in the `parseCompareArgs` describe
  block still matches.
- [ ] CLI runner output (`Usage: …` lines printed on parse
  failure by `runCompareCli`) is unchanged.
- [ ] No new tests are required by this slice.
  `option-spec.test.ts` already covers the primitives; the
  compare migration is a wiring change observable through
  `fit-path.test.ts`. **Optional:** add a single integration-style
  test in `option-spec.test.ts` (or a new file) that exercises
  `parseTokens` against the full `parseCompareArgsSpec` with a
  representative argv list, to make the spec itself a tested
  artifact. Implementer's call.
- [ ] `tsc --noEmit` (via `bun run typecheck`) passes.
- [ ] `bun test` passes locally.
- [ ] **Tag `1.5.0`.** After this slice lands and the parent
  issue's AAR is written, the user tags `1.5.0` (additive minor,
  no consumer-visible behavior change beyond — possibly — the
  `=`-syntax error-wording divergence flagged above).

## Proposed tests

No new tests are *required*. `fit-path.test.ts` is the regression
guard for `parseCompareArgs`; if it stays green with no
modifications, behavior is preserved.

**Optional addition** (implementer's judgment): one integration
test in `option-spec.test.ts` that runs `parseTokens` against
`parseCompareArgsSpec` with `["a.json", "b.json", "-f", "yaml"]`
and asserts the resulting `state.format === "yaml"` and
`positionals === ["a.json", "b.json"]`. This makes the spec
itself testable independently of `parseCompareArgs`'s wrapper.

No new mocks. No new fixtures.

## Affected artifacts

- **Modify** `src/cli/fit-path.ts`:
  - Add `parseCompareArgsSpec` constant.
  - Rewrite `parseCompareArgs` to delegate to `parseTokens` +
    `resolveFormatAndOutput`.
  - Delete the four duplicate private helpers
    (`parseFormatValue`, `inferFormatFromOutputPath`,
    `isOutputDirectory`, `readOptionValue`).
  - Trim now-unused imports (`existsSync`, `statSync` from
    `node:fs`; possibly `join` from `node:path`).
- **Optionally modify** `src/cli/option-spec.test.ts` — add the
  one integration test described above.
- **Untouched:**
  - `src/cli/fit-path.test.ts` — passes unchanged.
  - `src/cli/option-spec.ts` — public API does not grow.
  - `src/cli/compare.ts` — keeps importing `parseCompareArgs`
    and `CompareArgs` by name.
  - `src/cli/parse-ffp.ts`, `src/cli/parse-garmin.ts` —
    untouched.
  - `src/index.ts` — public exports unchanged.
  - `src/normalize.ts`, `src/parse-ffp.ts`,
    `src/parse-garmin.ts`, `src/normalize-shape.ts` — unrelated
    to this parent.
  - `context/ubiquitous-language.md` — no new domain terms in
    this slice. The option-spec terminology stays
    file-scoped to `src/cli/`.
  - `context/adr/` — ADR-0003 is optional (see open question
    above); skip unless the implementer judges it earns its
    keep.
  - README, CHANGELOG — entries written when parent #9 closes
    and `1.5.0` is tagged.

## Dependencies

- **Upstream:** sub-issue #10 (option-spec module + primitives
  + `parseCliArgs` migration). Closed.
- **Downstream:** none. This slice closes parent #9.
