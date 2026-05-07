# Sub-PRD — Parent #9: Shared CLI option-spec parser

> Translated to `issue.md`. This sub-PRD records the product-level intent —
> user stories and dependencies. Update `issue.md` for ongoing technical work.
> Update this file only if the underlying user stories themselves change.

## Scope

This parent owns the **CLI option-parsing seam**: a single option-spec
parser used by all three subcommands (`parse-ffp`, `parse-garmin`,
`compare`). The two existing parsers in `src/cli/fit-path.ts`
(`parseCliArgs` and `parseCompareArgs`) collapse into per-subcommand
specs that feed the shared parser. Helpers that today live as
file-private functions in `fit-path.ts` (`readOptionValue`,
`parseFormatValue`, `inferFormatFromOutputPath`, `isOutputDirectory`,
default-path resolution, `--format` ↔ `-o` extension conflict
detection) become primitives of the shared parser.

It does **not** own the vendor adapter seam (parent #4, done) or the
typed compare report (parent #5, done). It does not change the report's
externally-visible shape, default output paths, CLI flag names, or any
consumer-facing behavior. It does not introduce new flags or
subcommands.

## User stories owned by this parent

- **As the maintainer adding a fourth CLI subcommand** (hypothetical —
  not shipped this parent), I declare an option spec — positionals,
  allowed flags with their value parsers, defaults — and reuse the
  shared parser. I do not copy the format-vs-output extension conflict
  logic, the `=`-syntax value parser, the directory-vs-file output
  detection, or the default-path resolution. The new subcommand picks
  these up by being a spec.

- **As the maintainer adding a flag to an existing subcommand** (e.g.
  `--verbose` on `parse-ffp`), I add one entry to that subcommand's
  spec. I do not modify the parser implementation. The other
  subcommands are unaffected and unrebuilt.

- **As the maintainer fixing a flag-parsing bug** (e.g. `=`-syntax
  edge case), I read and edit one parser. There is no second parser
  to keep in sync; tests cover the bug at one site.

- **As the package's one real npm consumer** running existing scripts
  (`npx normalize-fit-file parse-ffp …`, `parse-garmin …`,
  `compare …`), every flag name, short alias, value format, default
  output path, and error message is unchanged. This parent ships as
  `1.5.0` — additive minor, no breaking changes.

- **As a CLI user** typing an invalid argument, I get the same error
  message I would have gotten before this parent (same wording, same
  exit code, same usage line printed by each subcommand's runner).

## Encounter statements (affecting this scope)

- The first encounter with the spec parser is reading
  `src/cli/parse-ffp.ts` (or its successor wiring) after this parent
  lands. The subcommand should read as **declare spec → parse argv with
  spec → run pipeline**, with the spec value visible as data. If a
  future maintainer must ask "where is `--sample` validated?" beyond
  the spec entry for `--sample`, the seam has not paid off.

- The second encounter is adding a fourth subcommand or a new flag.
  Both should land in one place — a spec entry — without touching the
  parser implementation. If either change still requires editing
  parser internals, the design has not paid off.

## Dependencies on other sub-PRDs

- **None upstream.** Parent #9 is independent of parent #4 (done) and
  parent #5 (done). It can ship after either or both have shipped. Per
  the cycle PRD, this parent ships as `1.5.0` after `1.4.0`.

- **Downstream:** none. This is the last structural parent in cycle
  `01-foundations`.

## Domain terms used

All terms are defined in `context/ubiquitous-language.md`:

- CLI subcommand
- `NormalizedFitData` (referenced indirectly via the `parse-*` runners)

This parent introduces no new domain terms in the public-language
sense. It introduces internal types — the option spec, parsed-args
result — that may need short glossary entries during implementation if
the spec API ends up surfacing concepts that future maintainers will
encounter when reading `fit-path.ts`. Resolve through implementation:
add to glossary only if the terms have meaning beyond
`fit-path.ts`'s file scope.

## Out of scope (explicit)

- **No new flags.** No `--verbose`, `--quiet`, `--config`, etc. on any
  subcommand. The parser must support adding them later as spec
  entries; this parent does not exercise that capability.
- **No new subcommands.** The CLI surface stays at `parse-ffp`,
  `parse-garmin`, `compare`.
- **No public exports.** The option spec type, the shared parser, and
  any helper types stay internal — not exported from `src/index.ts`.
- **No CLI runner changes other than wiring.** `parse-ffp.ts`,
  `parse-garmin.ts`, and `compare.ts` (the CLI entry points) are only
  edited to call the new parser. Their post-parse pipelines (read
  file → parse → normalize → write) are untouched.
- **No error-message rewording.** Every error string thrown by the
  parsers today is reproduced verbatim by the new parser, so existing
  test expectations on `toThrow(/.../)` patterns still match.
- **No usage-line rewording.** The "Usage: …" lines printed by each
  CLI runner on parse failure are unchanged in this parent (each
  runner still owns its own usage string).
