# Parent issue #9 — Shared CLI option-spec parser

Cycle: `01-foundations` · Ships as: `1.5.0` (additive minor) · ADR: none
expected (the option-spec shape is internal and a real trade-off only if
the design proves load-bearing across both slices; ADR decision deferred
to sub-issue #10).

Companion sub-PRD: [`sub-prd.md`](./sub-prd.md).

## Acceptance criteria

- [ ] One option-spec parser in `src/cli/` is the only CLI argument
  parser used by `parse-ffp`, `parse-garmin`, and `compare`. The
  current `parseCliArgs` and `parseCompareArgs` exports either
  disappear or become thin wrappers around the shared parser; they do
  not contain duplicated logic.
- [ ] Per-subcommand specs (positionals, allowed flags, defaults,
  default-path resolution rules) are declared as data alongside each
  CLI runner — `parse-ffp.ts`, `parse-garmin.ts`, `compare.ts` — or
  in a sibling module if co-locating crowds the runner.
- [ ] The format-vs-output-extension conflict rule, the `=`-syntax
  value parser, the directory-vs-file output detection, and the
  default-path resolution are all implemented exactly **once** in the
  shared parser. No subcommand re-implements any of them.
- [ ] None of the new types or functions (option spec types, the
  shared parser, any helper) are exported from `src/index.ts`.
- [ ] **Behavior preservation.** Existing tests in
  `src/cli/fit-path.test.ts` pass **unchanged**, with no weakened
  assertions and no fixture changes. Every error-message regex in the
  existing tests still matches.
- [ ] CLI runner output (`Usage: …` lines printed on parse failure by
  each runner) is unchanged.
- [ ] The combined LOC of `fit-path.ts` plus the new parser module is
  smaller than today's `fit-path.ts` (260 LOC). Combined LOC of the
  CLI test files does not grow materially.
- [ ] `tsc --noEmit` passes; package builds with `tsup` unchanged.

## Implementation approach

Vertical slices, in dependency order. Only the next slice is decomposed
in detail; later slices are written after the prior one lands so their
interface design reflects code that exists, not code that is speculated
(per the cycle's "decompose one slice ahead" practice).

1. **Sub-issue #10 — Spec parser, primitives, migrate `parseCliArgs`.**
   Introduce the option-spec types and the shared parser primitives
   (value reader for `=`-syntax, format-value parser, output-path
   resolver, conflict detector). Express the parse-ffp / parse-garmin
   spec (1 positional, `-f`, `-o`, `-r`, `-s`) and migrate
   `parseCliArgs` to delegate to the shared parser. Leave
   `parseCompareArgs` untouched and on its current implementation.
   `fit-path.test.ts` passes unchanged. See
   [`10-spec-parser-and-parse-cli-args-migration/sub-issue.md`](./10-spec-parser-and-parse-cli-args-migration/sub-issue.md).

2. **Sub-issue #11 — Migrate `parseCompareArgs`; collapse
   `fit-path.ts`.** Express the compare spec (2 positionals, `-f`,
   `-o`, no `-r`/`-s`, label derivation, `comparison-report` default
   basename) and migrate `parseCompareArgs` to the shared parser.
   Remove any logic from `fit-path.ts` that is no longer reachable
   after both subcommands use the spec. Closes parent #9 and unlocks
   tag `1.5.0`.   **Not decomposed yet** — written after #10 lands,
   when the post-#10 shape of the spec API is visible.

The package is publishable and tests pass after each sub-issue. Tag
`1.5.0` is cut after #11 lands, not after #10 alone.

## Dependencies

- **None upstream.** Independent of parent #4 (done) and parent #5
  (done).
- **Internal:** `src/cli/parse-ffp.ts`, `src/cli/parse-garmin.ts`,
  `src/cli/compare.ts` are the three CLI runners that call the
  parsers. Their post-parse logic (read → parse → normalize → write
  for parse-*; `runCompareCli`'s pipeline for compare) is untouched.
- **Test surface:** `src/cli/fit-path.test.ts` is the regression
  guard. It tests `parseCliArgs` and `parseCompareArgs` exhaustively
  via their public function surfaces, so behavior preservation is
  observable through it without changes.

## Flags

- [ ] **Behavior preservation is load-bearing.** The package's one
  real consumer runs CLI scripts. Flag names, short aliases, error
  messages, default output paths, and the format/output conflict
  rule must be byte-identical to today. The existing
  `fit-path.test.ts` is the regression guard; if any assertion needs
  to change to make a refactor pass, that change must be flagged to
  the user before proceeding. Resolve through implementation in #10
  (for `parseCliArgs`) and #11 (for `parseCompareArgs`).

- [ ] **Option-spec shape (declarative object vs. small builder vs.
  tagged union).** The cycle PRD lists this as RESOLVE THROUGH
  IMPLEMENTATION. Sub-issue #10 makes the choice — design-it-twice
  on at least the declarative-object and small-builder alternatives,
  picking on leverage, locality, and testability. The choice is
  load-bearing for #11; if #10's spec API turns out not to fit
  compare's two-positional + label-derivation case cleanly, #11 may
  flag back to #10 for a small revision before migrating compare.

- [ ] **Default-path resolution as data vs. as a hook.** Today
  parse-ffp/parse-garmin defaults to `<basename(fitPath)>.<format>`
  while compare defaults to `comparison-report.<format>`. The spec
  API needs to express both. Two options: (a) a default-basename
  *string* on the spec (compare uses `"comparison-report"`); (b) a
  default-basename *function* of parsed positionals (parse-* uses
  `args => basename(args.fitPath).replace(/\.fit$/, "")`). Option (b)
  subsumes (a) but is less declarative. Decide in #10's
  design-it-twice.

- [ ] **Co-location vs. separate spec files.** Per-subcommand specs
  may live next to the runner (`parse-ffp.ts` declares its own spec)
  or in `fit-path.ts` (which becomes the spec home). The choice is
  non-load-bearing — implementer's call in #10 for the parse-*
  spec, in #11 for compare's spec. May differ between the two if
  one runner's spec is too small to deserve its own file while the
  other's grows enough to warrant separation.
