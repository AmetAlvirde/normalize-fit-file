# Sub-issue #10 — Spec parser, primitives, migrate `parseCliArgs`

Parent: [#9 Shared CLI option-spec parser](../issue.md) · Cycle:
`01-foundations`.

## Description

Introduce the option-spec parser and its primitives, and route
`parseCliArgs` (the parser shared today by `parse-ffp` and
`parse-garmin`) through it. `parseCompareArgs` is **untouched** in
this slice — it stays on its current implementation in
`src/cli/fit-path.ts`. The slice proves the spec API design against
the more demanding of the two callers (5 flags including `--raw`
and `--sample`, 1 positional with `.fit` extension stripping for the
default basename) before the design is locked in for compare.

After this slice, `parseCliArgs` should be a thin function that
declares the parse-* option spec and delegates to the shared parser.
The format/output-extension conflict logic, the `=`-syntax value
parser, the dir-vs-file output detection, and the default-path
resolution should each exist in exactly one place: the shared parser
or its primitives. None of that logic should remain inline in
`parseCliArgs` after this slice.

`fit-path.test.ts` passes **unchanged**.

## Dependency classification

| Dependency | Category | Testing strategy |
| --- | --- | --- |
| `node:fs` (`existsSync`, `statSync` for dir-vs-file detection) | Irreplaceable | Existing `fit-path.test.ts` covers the dir-vs-file branch with `mkdirSync` / `rmSync` against a real temp dir. Unchanged. |
| `node:path` (`basename`, `join`, `resolve`) | In-process | Pure. Existing tests assert on resolved absolute paths via `process.cwd()`. Unchanged. |
| `src/cli/parse-ffp.ts` and `src/cli/parse-garmin.ts` (callers of `parseCliArgs`) | In-process | Untouched — they keep importing `parseCliArgs` and `rawOutputPath` by the same names. No change to their wiring. |
| `src/cli/compare.ts` and `parseCompareArgs` | In-process | Untouched in this slice. |

No new ports introduced. The option spec is structural data, not a
port. There is no second adapter family for argument parsing that
would justify port-and-adapter machinery (rule of three).

## Interface design

All new types and functions are **internal** (not exported from
`src/index.ts`). The existing `parseCliArgs`, `parseCompareArgs`,
`rawOutputPath`, `CliArgs`, and `CompareArgs` exports from
`fit-path.ts` keep the **same names and same return shapes** — they
are imported by name by the CLI runners and (for `CliArgs` /
`CompareArgs`) potentially consumed by tests. Internal callers may
change; the file's public surface to the rest of `src/cli/` does not.

### Chosen design — Alternative A: declarative spec object with typed value parsers

A single shared parser function takes:

- an `argv: string[]`,
- a spec describing positionals and flags,
- and returns a typed bag of parsed values plus the resolved
  `format` / `output` pair.

The spec is plain data. Each flag entry names its long form, optional
short alias, value-presence (`"none" | "required"`), and a value
parser that turns the raw string into its typed form (number for
`--sample`, the literal `"json" | "yaml"` for `--format`, identity
for `--output`). Boolean flags (`--raw`) use `"none"` and have no
value parser.

A separate "output resolution" step takes the parser's raw `format`
and `output` strings plus a default-basename rule (a string for
compare, a function-of-positionals for parse-*), runs the
format/extension conflict detection, the dir-vs-file detection, and
the default-path resolution. This step is shared because both
subcommand families need all of it.

```ts
// src/cli/option-spec.ts (proposed name; finalizable during implementation)

/** A flag's long form including the leading `--`. */
export type FlagLong = `--${string}`;
/** A flag's short alias including the leading `-`. */
export type FlagShort = `-${string}`;

export type FlagSpec<T> =
  | {
      long: FlagLong;
      short?: FlagShort;
      value: "none";
      /** Resulting field name on the parsed bag. */
      key: string;
      /** Setter invoked when the flag is present (no value). */
      onPresent: (state: Record<string, unknown>) => void;
    }
  | {
      long: FlagLong;
      short?: FlagShort;
      value: "required";
      key: string;
      /** Parses the raw value string into the typed bag value. */
      parse: (raw: string) => T;
      onValue: (state: Record<string, unknown>, parsed: T) => void;
    };

export type Positionals = {
  /** Inclusive minimum count. */
  min: number;
  /** Inclusive maximum count. Use Infinity for unbounded. */
  max: number;
  /** Error message when too few positionals are present. */
  missingMessage: string;
};

export type ParseSpec = {
  positionals: Positionals;
  flags: ReadonlyArray<FlagSpec<unknown>>;
};

/** Result before format/output resolution. */
export type ParsedTokens = {
  positionals: string[];
  state: Record<string, unknown>;
};

/** Tokenize argv against a spec; throws on unknown options or malformed values. */
export function parseTokens(argv: string[], spec: ParseSpec): ParsedTokens;

/** The format / output pair used by every subcommand. */
export type FormatOutput = {
  format: "json" | "yaml";
  output: string;
};

export type OutputResolution = {
  /** Either a literal default basename string, or a function of positionals. */
  defaultBasename: string | ((positionals: string[]) => string);
  /** Optional explicit format from the parsed flags. */
  formatExplicit?: "json" | "yaml" | undefined;
  /** Optional output path from the parsed flags. */
  outputOpt?: string | undefined;
};

/** Apply the format/extension conflict rule and the dir-vs-file default-path rule. */
export function resolveFormatAndOutput(r: OutputResolution): FormatOutput;
```

`parseCliArgs` after the migration becomes a wrapper that:

1. Builds the parse-* spec inline (or imports a `parseCliArgsSpec`
   constant from the same module).
2. Calls `parseTokens(argv, spec)`.
3. Asserts the single positional is present (the spec's
   `positionals.min === 1`, `max === 1` already enforces
   the count; the friendly message "Missing FIT file path
   (positional argument)" is the spec's `missingMessage`).
4. Calls `resolveFormatAndOutput` with `defaultBasename = pos =>
   basename(pos[0]).replace(/\.fit$/i, "") || "activity"`.
5. Returns a `CliArgs` literal — same shape as today.

### Invariants

- **`parseTokens` is pure.** Same `argv` + spec → same result; no
  I/O, no `process.cwd()`, no filesystem access. Filesystem access
  for dir-vs-file detection lives in `resolveFormatAndOutput`,
  which is the only impure boundary in the parser path.
- **Error messages match today's strings exactly.** `Missing FIT
  file path (positional argument)`, `Unexpected extra arguments:
  …`, `Unknown option: …`, `--format requires a value`,
  `-f requires a value`, `Invalid --format value: <v> (expected
  json or yaml)`, `Invalid --sample value: <v>`, and
  `--format <fmt> conflicts with output file extension (inferred
  <inferred>)`. Each error path has a regex assertion in
  `fit-path.test.ts`; matching today's strings is the regression
  contract.
- **Order of operations matches today.** Token parse first, then
  format/output resolution. Conflict detection runs only when both
  an explicit `--format` and an `-o` with a recognizable
  extension are present.
- **Short aliases share the same value-presence rule as their
  long form.** `-f` requires a value because `--format` does;
  `-r` does not because `--raw` does not.
- **`=`-syntax handling is uniform.** Any flag with
  `value === "required"` accepts both `--long value` and
  `--long=value` (and the short equivalents). The empty-RHS case
  (`--format=`) throws `<flag-label> requires a value`.

### Error modes

- `parseTokens` throws on unknown flags, missing values for
  required-value flags, and positional-count violations (using the
  spec's `missingMessage` or a derived "Unexpected extra arguments"
  message).
- Each flag's `parse` callback may throw with its own custom
  message (e.g. `Invalid --format value: <v> (expected json or
  yaml)`); `parseTokens` propagates those without wrapping.
- `resolveFormatAndOutput` throws on the format/extension
  conflict. It does **not** throw on missing output (that's
  handled by the default-basename rule).

### Alternatives considered

- **Alternative B — Small builder API**: a chainable `Spec()`
  builder (`Spec().positional({min:1,max:1}).flag("--format", ...)`).
  Rejected: the spec is small (≤5 flags per subcommand) and the
  builder buys ergonomics that don't pay off at this scale. A
  declarative object reads as data and serializes for tests; the
  builder hides spec construction inside method calls.

- **Alternative C — Tagged-union flag types with structural
  pattern-matching inside the parser**: split flag definitions
  by tag (`{tag: "boolean", ...}`, `{tag: "value", parse, ...}`)
  and `switch`-on tag inside `parseTokens`. Rejected as
  overengineering for two value-presence kinds. The chosen
  design's `value: "none" | "required"` discriminator is
  effectively the same union with a flatter API. If a third
  kind appears (e.g. `value: "optional"`) the design can grow
  into the full tagged union without breaking callers.

### Design-it-twice rationale

A wins on **leverage** (the spec is the primary artifact a future
maintainer reads when adding a flag — a declarative object is
self-describing) and on **testability** (`parseTokens` is pure and
the spec is plain data, so a synthetic spec for testing the parser
itself is trivial to construct). B and C lose to A on locality:
both require reading the parser implementation to understand what
the spec *means*. A makes the spec the reference and the parser
the mechanical interpreter.

A is recoverable to B or C later if the spec API ever supports
many flag kinds or grows configuration that benefits from a
builder. Going from A → B/C is straightforward; the reverse
(removing a builder, generalizing tags) is the kind of churn this
parent exists to prevent.

### Open questions resolved through implementation

- **Spec module location.** Options: a new `src/cli/option-spec.ts`
  file holds the types and `parseTokens` /
  `resolveFormatAndOutput`; or co-locate in `fit-path.ts` (which
  already holds the parsers). The former is preferred because
  `fit-path.ts` is mid-cycle being thinned, and a new module makes
  the boundary visible in the file tree. Implementer's choice;
  the slice's other acceptance criteria do not depend on it.

- **Where the parse-* spec lives.** Either alongside
  `parseCliArgs` inside the spec module, or co-located with the
  `parse-ffp.ts` runner. Today `parseCliArgs` is shared by both
  parse-ffp and parse-garmin so co-locating with one runner is
  asymmetric. Default: keep the parse-* spec next to
  `parseCliArgs` (i.e. in the spec module or in `fit-path.ts`).
  Implementer's choice.

- **Should `CliArgs` move?** The `CliArgs` type today lives in
  `fit-path.ts` and is imported by `parse-ffp.ts` and
  `parse-garmin.ts`. Moving it is **not** required by this slice;
  if the implementer decides moving is cleaner, the move must
  preserve the import name (`import { CliArgs } from
  "./fit-path"` may become `from "./option-spec"` only if both
  CLI runner imports are updated and no public export changes).

## Acceptance criteria

- [ ] New module exists exposing the option-spec types
  (`FlagSpec`, `ParseSpec`, `Positionals`, `ParsedTokens`,
  `OutputResolution`, `FormatOutput`) and the two functions
  (`parseTokens`, `resolveFormatAndOutput`). Module name finalizable
  during implementation; `src/cli/option-spec.ts` is the proposed
  name.
- [ ] None of the new names appear in `src/index.ts`.
- [ ] `parseCliArgs` is rewritten to:
  - Build / reference a `ParseSpec` describing the parse-* flags
    (`-f`/`--format`, `-o`/`--output`, `-r`/`--raw`,
    `-s`/`--sample`) and the single FIT-path positional.
  - Call `parseTokens(argv, spec)`.
  - Call `resolveFormatAndOutput` with the parse-*
    default-basename rule (`<basename(fitPath) sans .fit>` →
    fallback `"activity"`).
  - Return a `CliArgs` literal — same shape as today.
  - Contain **no** inline option-token loop, no inline
    format-value parser, no inline `=`-syntax handler, no
    inline directory-vs-file detection. All of that is in the
    new module.
- [ ] `parseCompareArgs` is **untouched** in this slice. Its
  inline parser remains. (#11 migrates it.)
- [ ] `rawOutputPath` is unchanged. It is unrelated to the
  option-spec parser.
- [ ] `src/cli/fit-path.test.ts` passes **unchanged**. No
  assertion is weakened, no fixture is altered, no error-message
  regex is loosened.
- [ ] New tests added at the seam (placement: a new
  `src/cli/option-spec.test.ts` is preferred):
  - `parseTokens` — boolean flag (`--raw` / `-r`) sets the bag
    field on presence; absent → unset.
  - `parseTokens` — required-value flag accepts `--flag value`,
    `--flag=value`, and short equivalents; rejects empty RHS.
  - `parseTokens` — unknown long flag throws `Unknown option:
    <flag>`.
  - `parseTokens` — value-required flag with no value throws
    `<flag-label> requires a value` (covers both long and short
    when the next token is missing or starts with `-`).
  - `parseTokens` — positional count below `min` throws the
    spec's `missingMessage`.
  - `parseTokens` — positional count above `max` throws
    `Unexpected extra arguments: …`.
  - `resolveFormatAndOutput` — explicit `--format` plus
    extension-bearing `-o` whose extension differs throws the
    conflict error with both formats named.
  - `resolveFormatAndOutput` — `-o` ending in `/` triggers the
    directory branch; default basename is appended.
  - `resolveFormatAndOutput` — `-o` pointing at an existing
    real directory triggers the directory branch
    (`mkdirSync` / `rmSync` against a temp dir, mirroring
    today's test).
  - `resolveFormatAndOutput` — default-basename **function**
    receives positionals and produces the expected basename
    (covers parse-*'s rule); a literal-string default-basename
    is also covered (covers compare's #11 case in advance, but
    the test is independent of #11 landing).
- [ ] `tsc --noEmit` passes.
- [ ] `bun test` passes locally.
- [ ] No ADR is committed in this slice. (The option-spec shape
  is recorded inside this sub-issue and the parent issue's flag
  list. ADR is reserved for #11 only if the cross-slice
  experience surfaces a decision worth promoting beyond this
  cycle.)

## Proposed tests

New file `src/cli/option-spec.test.ts` (or chosen name) — see the
`parseTokens` and `resolveFormatAndOutput` test list above. Each
test uses a synthetic `ParseSpec` constructed inline; tests do
not depend on the parse-* spec or the compare spec directly.

Existing `src/cli/fit-path.test.ts` is unchanged — it covers
`parseCliArgs` exhaustively and is the regression guard for the
migration.

No new mocks. The dir-vs-file tests reuse the
`_parse_cli_args_tmp_dir` pattern from the existing test for
`mkdirSync` + `rmSync`.

## Affected artifacts

- **Add** `src/cli/option-spec.ts` (or chosen name) — option-spec
  types, `parseTokens`, `resolveFormatAndOutput`.
- **Add** `src/cli/option-spec.test.ts` (or chosen name) — seam
  tests for the shared parser.
- **Modify** `src/cli/fit-path.ts` — rewire `parseCliArgs` to
  delegate to the new module. Remove the inline option-token loop
  for the parse-* path. Keep `rawOutputPath`. Keep
  `parseCompareArgs` and its private helpers as-is (they may
  share file space with `parseCliArgs`'s now-deleted helpers if
  the implementer chooses to inline-leave them for #11; the
  cleaner option is to also move shared helpers like
  `inferFormatFromOutputPath`, `isOutputDirectory`,
  `parseFormatValue`, `readOptionValue` into `option-spec.ts`,
  marking the duplicated copies in `parseCompareArgs` as
  unchanged for #11 to delete). Resolve through implementation.
- **Untouched:**
  - `src/cli/fit-path.test.ts` — passes unchanged.
  - `src/cli/parse-ffp.ts` and `src/cli/parse-garmin.ts` — keep
    importing `parseCliArgs` and `rawOutputPath` by name. No
    edits.
  - `src/cli/compare.ts` and `parseCompareArgs` — untouched in
    this slice.
  - `src/index.ts` — public exports unchanged. No new names
    exposed.
  - `src/normalize.ts`, `src/parse-ffp.ts`, `src/parse-garmin.ts`,
    `src/normalize-shape.ts` — unrelated to this parent.
  - README, CHANGELOG — entries written when parent #9 closes
    and `1.5.0` is tagged.
  - `context/ubiquitous-language.md` — no new domain terms in
    this slice. If `parseTokens` / option-spec terminology turns
    out to be referenced from outside `fit-path.ts` /
    `option-spec.ts`, add entries during #11.
  - `context/adr/` — no ADR in this slice.

## Dependencies

- **Upstream:** none. This is the first slice of parent #9.
- **Downstream:** sub-issue #11 (compare migration + `fit-path.ts`
  collapse) consumes the spec API established here.
