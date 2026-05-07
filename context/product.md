# Product: normalize-fit-file

## Elevator pitch

`normalize-fit-file` turns FIT (`.fit`) binaries from Garmin, Stryd, and other
vendors into a single vendor-neutral shape — JSON, YAML, or a plain JavaScript
object — and compares two normalized files systematically. It ships as a
TypeScript library and a small `npx normalize-fit-file` CLI.

## Intentions

- Vendor neutrality at the data layer: one `NormalizedFitData` shape, regardless
  of which parser produced the input.
- Comparability: two normalized files can always be diffed without
  vendor-specific glue.
- Library-first: every CLI subcommand is a thin wrapper over an exported
  function. Programmatic users get the same behavior.
- Predictable normalization: field renaming is explicit and deterministic; no
  silent guesses where a vendor label could collide with a FIT field.

## Goals

- A stable normalized shape (`{ metadata, deviceInfo, session, laps, records }`)
  that downstream consumers can rely on across releases.
- Two parser adapters today (`fit-file-parser`, `@garmin/fitsdk`) with room for
  more without invasive change.
- A compare report that surfaces field coverage, scalar value agreement, record
  completeness, and type-quality drift between any two normalized files.

## Access surface

- **Library:** ESM + CJS exports from `src/index.ts` (`normalizeFFP`,
  `normalizeGarmin`, `parseFitBuffer`, type exports, rename helpers).
- **CLI:** `npx normalize-fit-file <subcommand>` — `parse-ffp`, `parse-garmin`,
  `compare`. Same options across parse subcommands.
- **In this repo:** `bun run parse:ffp | parse:garmin | compare` for dev.

## Work boundaries

In scope: parsing, field renaming, normalization to a fixed shape, comparing two
normalized files, writing JSON/YAML output.

Out of scope: activity analysis, plotting, training-load metrics, persistent
storage, network upload, account or device discovery, real-time streaming.

## Generative core

The single normalized shape is the spine. Every adapter, every output format,
every comparison rule attaches to it. New vendors plug in by emitting the same
shape; new comparison concerns read from it.

## Coherence signals

- Adding a new vendor adapter does not change the public types in
  `src/index.ts`.
- Renaming or restructuring internal helpers does not change CLI flags or
  library exports.
- A normalized JSON file written by version N can be diffed against one written
  by version N+M without manual remapping.

## Constraints

- **Runtime:** Node 18+ (CLI and library).
- **Hard dep:** `fit-file-parser` (bundled).
- **Optional dep:** `@garmin/fitsdk` (only used by `parse-garmin` /
  `normalizeGarmin`).
- **Build:** `tsup` produces ESM + CJS + types; only `dist/` is published.
- **Dev runtime:** Bun is supported for running TypeScript directly.
- **Public API:** treated as load-bearing — there is at least one real consumer.
